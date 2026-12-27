using ControlService.Application.Auth;
using ControlService.Application.Common;
using ControlService.Domain.Common;

namespace ControlService.Application.Users.ResetUserPassword;

public sealed class ResetUserPasswordHandler(
    IUserRepository users,
    ICredentialStore credentials,
    ISessionStore sessions) : ICommandHandler<ResetUserPasswordCommand, Unit>
{
    public async Task<Result<Unit>> Handle(ResetUserPasswordCommand command, CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(command.Id, cancellationToken);
        if (user is null)
        {
            return Result<Unit>.Failure(CommonErrors.NotFound);
        }

        var systemCheck = user.EnsureNotSystem();
        if (systemCheck.IsFailure)
        {
            return Result<Unit>.Failure(systemCheck.Error);
        }

        // No cancellation from the first write on: a client that gives up must not leave the password reset and the
        // sessions open (AUTH-29).
        await credentials.ResetPasswordAsync(user.Id, command.TemporaryPassword, CancellationToken.None);

        // After the password: in the opposite order, the person could sign in again with the old one in between.
        await sessions.EndAllAsync(user.Id, CancellationToken.None);
        return Result<Unit>.Success(default);
    }
}
