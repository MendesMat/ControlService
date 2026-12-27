using ControlService.Application.Auth;
using ControlService.Application.Common;
using ControlService.Domain.Common;

namespace ControlService.Application.Users.DeactivateUser;

public sealed class DeactivateUserHandler(
    IUserRepository users,
    IUnitOfWork unitOfWork,
    ISessionStore sessions,
    TimeProvider timeProvider) : ICommandHandler<DeactivateUserCommand, UserResponse>
{
    public async Task<Result<UserResponse>> Handle(DeactivateUserCommand command, CancellationToken cancellationToken)
    {
        var user = await users.GetForUpdateAsync(command.Id, command.Version, cancellationToken);
        if (user is null)
        {
            return Result<UserResponse>.Failure(CommonErrors.NotFound);
        }

        var deactivated = user.Deactivate(command.By, timeProvider.GetUtcNow());
        if (deactivated.IsFailure)
        {
            return Result<UserResponse>.Failure(deactivated.Error);
        }

        // No cancellation from the save on: a client that gives up must not leave the user deactivated and the sessions
        // open (AUTH-21, USR-17).
        var saved = await unitOfWork.SaveChangesAsync(CancellationToken.None);
        if (saved.IsFailure)
        {
            return Result<UserResponse>.Failure(saved.Error);
        }

        // Ending the sessions is immediate, outside the save above, so it comes after it: a refusal for an old version
        // must not disconnect someone who is still active (AUTH-21).
        await sessions.EndAllAsync(user.Id, CancellationToken.None);

        var displayNames = await users.GetDisplayNamesAsync(user.AuthorIds(), cancellationToken);
        return Result<UserResponse>.Success(user.ToResponse(displayNames));
    }
}
