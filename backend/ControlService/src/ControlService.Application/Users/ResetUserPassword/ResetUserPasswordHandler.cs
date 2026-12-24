using ControlService.Application.Auth;
using ControlService.Application.Common;
using ControlService.Domain.Common;

namespace ControlService.Application.Users.ResetUserPassword;

public sealed class ResetUserPasswordHandler(ICredentialStore credentials, ISessionStore sessions)
    : ICommandHandler<ResetUserPasswordCommand, Unit>
{
    public async Task<Result<Unit>> Handle(ResetUserPasswordCommand command, CancellationToken cancellationToken)
    {
        await credentials.ResetPasswordAsync(command.Id, command.TemporaryPassword, cancellationToken);

        // After the password: in the opposite order, the person could sign in again with the old one in between.
        await sessions.EndAllAsync(command.Id, cancellationToken);
        return Result<Unit>.Success(default);
    }
}
