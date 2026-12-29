using ControlService.Application.Common;
using ControlService.Application.Users;
using ControlService.Domain.Common;

namespace ControlService.Application.Auth.ChangePassword;

public sealed class ChangePasswordHandler(
    IUserRepository users,
    ICredentialStore credentials,
    ISessionStore sessions,
    IAccessTokenIssuer accessTokens) : ICommandHandler<ChangePasswordCommand, SessionGrant>
{
    public async Task<Result<SessionGrant>> Handle(ChangePasswordCommand command, CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(command.UserId, cancellationToken);
        if (user is null)
        {
            return Result<SessionGrant>.Failure(AuthErrors.SessionExpired);
        }

        // Read before the session is checked: a reset that runs from here on changes it, and the new password is then
        // not saved over the temporary one (AUTH-35).
        var currentStamp = await credentials.GetSecurityStampAsync(command.UserId, cancellationToken);

        // Resetting a password ends the sessions, but an access token outlives its session: without this check, the old
        // token would choose the new password without knowing the temporary one (AUTH-34).
        if (!await sessions.ExistsAsync(command.SessionId, cancellationToken))
        {
            return Result<SessionGrant>.Failure(AuthErrors.SessionExpired);
        }

        if (currentStamp is null || !await credentials.MustChangePasswordAsync(command.UserId, cancellationToken))
        {
            return Result<SessionGrant>.Failure(AuthErrors.PasswordAlreadyCreated);
        }

        if (await credentials.IsCurrentPasswordAsync(command.UserId, command.Password, cancellationToken))
        {
            return Result<SessionGrant>.Failure(AuthErrors.NewPasswordEqualsTemporary);
        }

        // No cancellation from the first write until the old sessions end: a client that gives up must not leave the
        // new password saved and those sessions open.
        var newStamp = await credentials.ReplacePasswordAsync(
            command.UserId, command.Password, currentStamp, CancellationToken.None);
        if (newStamp is null)
        {
            return Result<SessionGrant>.Failure(AuthErrors.SessionExpired);
        }

        // A new password ends every session, including the one that asked for the change.
        await sessions.EndAllAsync(command.UserId, CancellationToken.None);
        var session = await sessions.StartAsync(command.UserId, cancellationToken);

        // A reset that ran after the new password was saved did not see this session (AUTH-35).
        if (!await credentials.IsCurrentSecurityStampAsync(command.UserId, newStamp, cancellationToken))
        {
            await sessions.EndAsync(session.SessionId, cancellationToken);
            return Result<SessionGrant>.Failure(AuthErrors.SessionExpired);
        }

        var accessToken = accessTokens.Issue(command.UserId, session.SessionId, mustChangePassword: false);

        return Result<SessionGrant>.Success(SessionGrant.From(command.UserId, accessToken, session, mustChangePassword: false));
    }
}
