using ControlService.Application.Auth;
using ControlService.Domain.Common;
using ControlService.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ControlService.Infrastructure.Auth;

/// <summary>Passwords, lockout and the mandatory-change flag on top of Identity's UserManager, without
/// SignInManager. Lockout is checked before the password, and an attempt made while locked out is
/// not counted. The Admin is never locked out.</summary>
public sealed class CredentialStore(UserManager<UserCredential> users, AppDbContext dbContext) : ICredentialStore
{
    // Not UserManager.CreateAsync: it saves by itself, and the credential has to be saved with the user (AUTH-02).
    public void AddWithTemporaryPassword(Guid userId, string temporaryPassword) =>
        dbContext.Set<UserCredential>().Add(
            UserCredential.CreateWithTemporaryPassword(userId, temporaryPassword, users.PasswordHasher));

    public async Task<CredentialCheck> CheckPasswordAsync(Guid userId, string password, CancellationToken cancellationToken)
    {
        var credential = await FindAsync(userId);
        if (credential is null)
        {
            return CredentialCheck.Failed;
        }

        // The demo password is public, so locking the Admin would only let any visitor take the demo down (AUTH-36).
        var isDemoAccount = userId == SystemIds.AdminUser;
        if (!isDemoAccount && await users.IsLockedOutAsync(credential))
        {
            return await LockedOutAsync(credential);
        }

        if (await users.CheckPasswordAsync(credential, password))
        {
            await ClearFailedAttemptsAsync(userId, cancellationToken);
            return CredentialCheck.Succeeded(credential.SecurityStamp!);
        }

        if (isDemoAccount)
        {
            return CredentialCheck.Failed;
        }

        await users.AccessFailedAsync(credential);
        return await users.IsLockedOutAsync(credential) ? await LockedOutAsync(credential) : CredentialCheck.Failed;
    }

    public Task<string?> GetSecurityStampAsync(Guid userId, CancellationToken cancellationToken) =>
        dbContext.Set<UserCredential>()
            .Where(credential => credential.Id == userId)
            .Select(credential => credential.SecurityStamp)
            .SingleOrDefaultAsync(cancellationToken);

    public Task<bool> IsCurrentSecurityStampAsync(Guid userId, string securityStamp, CancellationToken cancellationToken) =>
        // A query, not FindByIdAsync: that one returns the copy this request already read.
        dbContext.Set<UserCredential>().AnyAsync(
            credential => credential.Id == userId && credential.SecurityStamp == securityStamp, cancellationToken);

    public async Task<bool> IsCurrentPasswordAsync(Guid userId, string password, CancellationToken cancellationToken)
    {
        var credential = await FindAsync(userId);
        return credential is not null && await users.CheckPasswordAsync(credential, password);
    }

    public async Task<bool> MustChangePasswordAsync(Guid userId, CancellationToken cancellationToken) =>
        (await FindAsync(userId))?.MustChangePassword ?? false;

    public async Task<string?> ReplacePasswordAsync(
        Guid userId, string newPassword, string expectedSecurityStamp, CancellationToken cancellationToken)
    {
        var renewed = UserCredential.CreateWithPassword(userId, newPassword, users.PasswordHasher);

        // One UPDATE conditioned on the security stamp instead of UserManager, which compares the concurrency stamp: a
        // wrong password in another request changes that one, and must not refuse the new password. Both are renewed: the
        // concurrency stamp makes a sign-in attempt in progress fail to save, and not restore the old password.
        var updated = await dbContext.Set<UserCredential>()
            .Where(credential => credential.Id == userId && credential.SecurityStamp == expectedSecurityStamp)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(credential => credential.PasswordHash, renewed.PasswordHash)
                    .SetProperty(credential => credential.MustChangePassword, renewed.MustChangePassword)
                    .SetProperty(credential => credential.SecurityStamp, renewed.SecurityStamp)
                    .SetProperty(credential => credential.ConcurrencyStamp, renewed.ConcurrencyStamp),
                cancellationToken);
        return updated == 0 ? null : renewed.SecurityStamp;
    }

    public async Task ResetPasswordAsync(Guid userId, string temporaryPassword, CancellationToken cancellationToken)
    {
        var renewed = UserCredential.CreateWithTemporaryPassword(userId, temporaryPassword, users.PasswordHasher);

        // One UPDATE instead of UserManager, which refuses to save when a sign-in attempt changed the credential in the
        // meantime. The new concurrency stamp makes an attempt in progress fail to save, and not restore the old password.
        var updated = await dbContext.Set<UserCredential>()
            .Where(credential => credential.Id == userId)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(credential => credential.PasswordHash, renewed.PasswordHash)
                    .SetProperty(credential => credential.MustChangePassword, renewed.MustChangePassword)
                    .SetProperty(credential => credential.LockoutEnd, renewed.LockoutEnd)
                    .SetProperty(credential => credential.AccessFailedCount, renewed.AccessFailedCount)
                    .SetProperty(credential => credential.SecurityStamp, renewed.SecurityStamp)
                    .SetProperty(credential => credential.ConcurrencyStamp, renewed.ConcurrencyStamp),
                cancellationToken);
        if (updated == 0)
        {
            throw new InvalidOperationException("The user has no credential.");
        }
    }

    private async Task<UserCredential?> FindAsync(Guid userId) => await users.FindByIdAsync(userId.ToString());

    // One UPDATE instead of UserManager: when the password is reset during the check, its save is refused and stays
    // pending, and saving the new session would then fail (AUTH-35).
    private Task<int> ClearFailedAttemptsAsync(Guid userId, CancellationToken cancellationToken) =>
        dbContext.Set<UserCredential>()
            .Where(credential => credential.Id == userId && credential.AccessFailedCount > 0)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(credential => credential.AccessFailedCount, 0),
                cancellationToken);

    private async Task<CredentialCheck> LockedOutAsync(UserCredential credential) =>
        CredentialCheck.LockedOut((await users.GetLockoutEndDateAsync(credential))!.Value);
}
