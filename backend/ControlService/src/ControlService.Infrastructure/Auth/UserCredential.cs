using Microsoft.AspNetCore.Identity;

namespace ControlService.Infrastructure.Auth;

/// <summary>The person's credential: password hash, lockout counter and security stamp, kept apart
/// from the user record (AUTH-19). `Id` is the user's id and `UserName` is that id too, so nothing
/// needs syncing when a login changes; Identity's e-mail and phone columns stay empty.</summary>
public sealed class UserCredential : IdentityUser<Guid>
{
    /// <summary>True while the account still has a temporary password (AUTH-14).</summary>
    public bool MustChangePassword { get; set; }

    /// <summary>A credential with a password that must be replaced at the first sign-in (AUTH-14): the temporary
    /// password of a new user, or the one a reset sets, whose values are copied to the stored credential (AUTH-29).
    /// Not saved by this method.</summary>
    public static UserCredential CreateWithTemporaryPassword(Guid userId, string password, IPasswordHasher<UserCredential> hasher)
    {
        var credential = CreateWithPassword(userId, password, hasher);
        credential.MustChangePassword = true;
        return credential;
    }

    /// <summary>A credential with no mandatory change: the Admin's fixed demo password (AUTH-13, AUTH-15), or the
    /// password a person chose, whose values the password change copies to the stored credential (AUTH-14).
    /// Not saved by this method.</summary>
    public static UserCredential CreateWithPassword(Guid userId, string password, IPasswordHasher<UserCredential> hasher)
    {
        var id = userId.ToString();
        var credential = new UserCredential
        {
            Id = userId,
            UserName = id,
            NormalizedUserName = id.ToUpperInvariant(),
            SecurityStamp = Guid.NewGuid().ToString(),
            LockoutEnabled = true,
        };
        credential.PasswordHash = hasher.HashPassword(credential, password);
        return credential;
    }
}
