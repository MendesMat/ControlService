namespace ControlService.Application.Auth;

/// <summary>Sessions are refresh tokens stored hashed (AUTH-19).</summary>
public interface ISessionStore
{
    Task<SessionTokens> StartAsync(Guid userId, CancellationToken cancellationToken);

    Task EndAsync(Guid sessionId, CancellationToken cancellationToken);

    Task EndAllAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>False when the session was ended or its idle time ran out.</summary>
    Task<bool> ExistsAsync(Guid sessionId, CancellationToken cancellationToken);

    /// <summary>Replaces a valid refresh token with a new one, or returns null when the token is
    /// unknown or has expired. Two calls with the same token never both succeed.</summary>
    Task<RotatedSession?> RotateAsync(string refreshToken, CancellationToken cancellationToken);
}
