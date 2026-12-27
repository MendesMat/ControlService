namespace ControlService.Application.Auth;

/// <summary>Passwords, lockout and the mandatory-change flag. Credentials are not part of the user
/// record (AUTH-19); lockout counting lives behind this interface.</summary>
public interface ICredentialStore
{
    Task<CredentialCheck> CheckPasswordAsync(Guid userId, string password, CancellationToken cancellationToken);

    /// <summary>The security stamp stored now, or null when the user has no credential. Like
    /// <see cref="IsCurrentSecurityStampAsync"/>, it always reads the database.</summary>
    Task<string?> GetSecurityStampAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>False once the password that had this security stamp was replaced or reset, by this request or by
    /// another one: it always reads the database (AUTH-35).</summary>
    Task<bool> IsCurrentSecurityStampAsync(Guid userId, string securityStamp, CancellationToken cancellationToken);

    /// <summary>Compares without counting a failure toward the lockout: it is not a sign-in attempt.</summary>
    Task<bool> IsCurrentPasswordAsync(Guid userId, string password, CancellationToken cancellationToken);

    /// <summary>Sets a new password, clears the mandatory-change flag and returns the security stamp it wrote. Writes
    /// nothing and returns null when the stored security stamp is no longer the expected one (AUTH-35).</summary>
    Task<string?> ReplacePasswordAsync(
        Guid userId, string newPassword, string expectedSecurityStamp, CancellationToken cancellationToken);

    /// <summary>Sets a temporary password that must be replaced at the next sign-in (AUTH-14, AUTH-29), and clears the
    /// lockout and the count of failed attempts. It is saved at once, outside the unit of work.</summary>
    Task ResetPasswordAsync(Guid userId, string temporaryPassword, CancellationToken cancellationToken);

    /// <summary>Adds the credential of a new user, with the temporary password and the mandatory change (AUTH-02,
    /// AUTH-14), to the save in progress without saving: the unit of work stores it together with the user.</summary>
    void AddWithTemporaryPassword(Guid userId, string temporaryPassword);

    /// <summary>True while the account still has a temporary password (AUTH-14).</summary>
    Task<bool> MustChangePasswordAsync(Guid userId, CancellationToken cancellationToken);
}
