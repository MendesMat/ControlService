using ControlService.Application.Common;
using ControlService.Domain.Common;

namespace ControlService.Application.Users.DeactivateUser;

public sealed class DeactivateUserHandler(
    IUserRepository users,
    IUnitOfWork unitOfWork,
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

        var saved = await unitOfWork.SaveChangesAsync(cancellationToken);
        if (saved.IsFailure)
        {
            return Result<UserResponse>.Failure(saved.Error);
        }

        var displayNames = await users.GetDisplayNamesAsync(user.AuthorIds(), cancellationToken);
        return Result<UserResponse>.Success(user.ToResponse(displayNames));
    }
}
