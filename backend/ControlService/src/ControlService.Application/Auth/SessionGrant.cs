namespace ControlService.Application.Auth;

/// <summary>What a sign-in, a refresh or a password change grants. The endpoint sends the first
/// four in the body and the refresh token in its cookie.</summary>
public sealed record SessionGrant(
    Guid UserId,
    string AccessToken,
    int ExpiresIn,
    bool MustChangePassword,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAt)
{
    public static SessionGrant From(Guid userId, AccessToken accessToken, SessionTokens session, bool mustChangePassword) =>
        new(userId, accessToken.Value, accessToken.ExpiresInSeconds, mustChangePassword, session.RefreshToken, session.ExpiresAt);
}
