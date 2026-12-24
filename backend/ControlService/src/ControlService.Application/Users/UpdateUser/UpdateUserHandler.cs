using ControlService.Application.Common;
using ControlService.Application.PermissionProfiles;
using ControlService.Domain.Common;
using ControlService.Domain.Users;

namespace ControlService.Application.Users.UpdateUser;

public sealed class UpdateUserHandler(
    IUserRepository users,
    IPermissionProfileRepository profiles,
    IUnitOfWork unitOfWork) : ICommandHandler<UpdateUserCommand, UserResponse>
{
    public async Task<Result<UserResponse>> Handle(UpdateUserCommand command, CancellationToken cancellationToken)
    {
        var user = await users.GetForUpdateAsync(command.Id, command.Version, cancellationToken);
        if (user is null)
        {
            return Result<UserResponse>.Failure(CommonErrors.NotFound);
        }

        var record = command.Record;
        // Before the uniqueness check, so the Admin is refused as a system record whatever login comes (USR-28).
        // Nothing is written when a later check refuses.
        var changed = user.ChangeRecord(
            Login.Create(record.Login).Value,
            EmailAddress.Create(record.Email).Value,
            record.DisplayName,
            record.FullName,
            record.ToPersonalData());
        if (changed.IsFailure)
        {
            return Result<UserResponse>.Failure(changed.Error);
        }

        // The person's own login and display name are not duplicates.
        var loginOwner = await users.GetByLoginAsync(user.Login, cancellationToken);
        var displayNameOwner = await users.GetByNormalizedDisplayNameAsync(user.NormalizedDisplayName, cancellationToken);
        var takenLogin = loginOwner?.Id == user.Id ? null : loginOwner?.Login.Value;
        var takenDisplayName = displayNameOwner?.Id == user.Id ? null : displayNameOwner?.DisplayName;
        if (takenLogin is not null || takenDisplayName is not null)
        {
            return Result<UserResponse>.Failure(UserErrors.Duplicates(takenLogin, takenDisplayName));
        }

        // A profile that does not exist is discarded, not an error (USR-13).
        var existingProfiles = await profiles.ListByIdsAsync(record.ProfileIds, cancellationToken);
        var assigned = user.AssignProfiles(existingProfiles.Select(profile => profile.Id));
        if (assigned.IsFailure)
        {
            return Result<UserResponse>.Failure(assigned.Error);
        }

        var saved = await unitOfWork.SaveChangesAsync(cancellationToken);
        if (saved.IsFailure)
        {
            return Result<UserResponse>.Failure(saved.Error);
        }

        var displayNames = await users.GetDisplayNamesAsync(user.AuthorIds(), cancellationToken);
        return Result<UserResponse>.Success(user.ToResponse(displayNames));
    }
}
