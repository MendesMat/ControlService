using ControlService.Application.Common;
using ControlService.Domain.Common;

namespace ControlService.Application.Users.ReactivateUser;

public sealed class ReactivateUserHandler(
    IUserRepository users,
    IUnitOfWork unitOfWork) : ICommandHandler<ReactivateUserCommand, UserResponse>
{
    public async Task<Result<UserResponse>> Handle(ReactivateUserCommand command, CancellationToken cancellationToken)
    {
        var user = await users.GetForUpdateAsync(command.Id, command.Version, cancellationToken);
        if (user is null)
        {
            return Result<UserResponse>.Failure(CommonErrors.NotFound);
        }

        var reactivated = user.Reactivate();
        if (reactivated.IsFailure)
        {
            return Result<UserResponse>.Failure(reactivated.Error);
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
