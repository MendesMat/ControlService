namespace ControlService.Application.Auth;

public enum CredentialCheckOutcome
{
    Succeeded,
    Failed,
    LockedOut,
}

/// <summary>The result of checking a password against the person's credential, lockout included
/// (AUTH-08). A login with no credential fails like a wrong password. A success carries the security stamp of the password
/// that was verified, which changes when the password does and also when Identity saves a new hash of the same
/// password.</summary>
public sealed record CredentialCheck(
    CredentialCheckOutcome Outcome, DateTimeOffset? LockoutEnd = null, string? SecurityStamp = null)
{
    public static CredentialCheck Succeeded(string securityStamp) =>
        new(CredentialCheckOutcome.Succeeded, SecurityStamp: securityStamp);

    public static CredentialCheck Failed { get; } = new(CredentialCheckOutcome.Failed);

    public static CredentialCheck LockedOut(DateTimeOffset lockoutEnd) => new(CredentialCheckOutcome.LockedOut, lockoutEnd);
}
