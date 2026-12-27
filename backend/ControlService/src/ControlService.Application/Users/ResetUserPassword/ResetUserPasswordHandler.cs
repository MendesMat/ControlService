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
        // Before the password: an old session must not replace the temporary password as soon as it is saved (AUTH-34).
        await sessions.EndAllAsync(user.Id, CancellationToken.None);
        await credentials.ResetPasswordAsync(user.Id, command.TemporaryPassword, CancellationToken.None);

        // And again after it: until the password was saved, the person could still sign in with the old one.
        await sessions.EndAllAsync(user.Id, CancellationToken.None);
        return Result<Unit>.Success(default);
    }
}
