using ControlService.Application.Auth;

namespace ControlService.API.Auth;

/// <summary>The body of sign-in, refresh and change-password. `ExpiresIn` is in seconds, not a
/// timestamp, so a wrong clock on the person's computer does not break the refresh decision.</summary>
public sealed record SessionResponse(Guid UserId, string AccessToken, int ExpiresIn, bool MustChangePassword)
{
    public static SessionResponse From(SessionGrant grant) => new(grant.UserId, grant.AccessToken, grant.ExpiresIn, grant.MustChangePassword);
}
