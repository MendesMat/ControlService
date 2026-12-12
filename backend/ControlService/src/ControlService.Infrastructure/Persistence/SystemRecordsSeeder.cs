using ControlService.Domain.Common;
using ControlService.Domain.PermissionProfiles;
using ControlService.Domain.Users;
using ControlService.Infrastructure.Auth;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ControlService.Infrastructure.Persistence;

/// <summary>Inserts the Admin, its credential and the Gerenciador profile only when missing, so
/// restarting the application never duplicates or changes them (the Admin comes
/// first, since the profile's authorship references it). The credential is checked apart from the
/// Admin row, so databases created before authentication get it too.</summary>
public static class SystemRecordsSeeder
{
    /// <summary>The demo account's password: fixed and shown on the sign-in screen, so it is not a secret
    /// (AUTH-13, decision 21). Sign-in does not check its length, so it keeps working even if
    /// Auth:PasswordMinLength is set above its 8 characters.</summary>
    public const string AdminPassword = "admin123";

    public static void Seed(DbContext context, string adminEmail)
    {
        var db = (AppDbContext)context;
        AddMissingRecords(db, adminEmail,
            db.Users.Any(user => user.Id == SystemIds.AdminUser),
            db.Set<UserCredential>().Any(credential => credential.Id == SystemIds.AdminUser),
            db.PermissionProfiles.Any(profile => profile.Id == SystemIds.ManagerProfile));
        db.SaveChanges();
    }

    public static async Task SeedAsync(DbContext context, string adminEmail, CancellationToken cancellationToken)
    {
        var db = (AppDbContext)context;
        AddMissingRecords(db, adminEmail,
            await db.Users.AnyAsync(user => user.Id == SystemIds.AdminUser, cancellationToken),
            await db.Set<UserCredential>().AnyAsync(credential => credential.Id == SystemIds.AdminUser, cancellationToken),
            await db.PermissionProfiles.AnyAsync(profile => profile.Id == SystemIds.ManagerProfile, cancellationToken));
        await db.SaveChangesAsync(cancellationToken);
    }

    private static void AddMissingRecords(
        AppDbContext db, string adminEmail, bool hasAdmin, bool hasAdminCredential, bool hasManagerProfile)
    {
        if (!hasAdmin)
        {
            db.Users.Add(User.CreateAdmin(EmailAddress.Create(adminEmail).Value));
        }

        if (!hasAdminCredential)
        {
            db.Set<UserCredential>().Add(
                UserCredential.CreateWithPassword(SystemIds.AdminUser, AdminPassword, new PasswordHasher<UserCredential>()));
        }

        if (!hasManagerProfile)
        {
            db.PermissionProfiles.Add(PermissionProfile.CreateManagerProfile());
        }
    }
}
