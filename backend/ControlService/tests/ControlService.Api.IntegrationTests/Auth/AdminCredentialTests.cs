using ControlService.Api.IntegrationTests.Common;
using ControlService.Domain.Common;
using ControlService.Infrastructure.Auth;
using ControlService.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ControlService.Api.IntegrationTests.Auth;

public sealed class AdminCredentialTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    // #63-T01
    [Fact]
    public async Task Startup_creates_the_admin_credential_with_the_demo_password_and_no_mandatory_change() // AUTH-13, AUTH-15
    {
        // The first host already created it; removing it lets the next start prove it is created when missing.
        await AuthTestSupport.DeleteAdminCredentialAsync(factory.Services);

        using var restarted = factory.WithWebHostBuilder(_ => { });
        await using var scope = restarted.Services.CreateAsyncScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<UserCredential>>();

        var credential = await users.FindByIdAsync(SystemIds.AdminUser.ToString());

        credential.ShouldNotBeNull();
        credential.UserName.ShouldBe(SystemIds.AdminUser.ToString());
        (await users.CheckPasswordAsync(credential, AuthTestSupport.AdminPassword)).ShouldBeTrue();
        credential.MustChangePassword.ShouldBeFalse();
    }

    // #63-T02
    [Fact]
    public async Task Restarting_neither_duplicates_nor_changes_the_admin_credential() // decision 16
    {
        await AuthTestSupport.DeleteAdminCredentialAsync(factory.Services);
        using var first = factory.WithWebHostBuilder(_ => { });
        var hashBefore = await AdminPasswordHashesAsync(first.Services);

        using var restarted = factory.WithWebHostBuilder(_ => { });
        var hashAfter = await AdminPasswordHashesAsync(restarted.Services);

        hashBefore.ShouldHaveSingleItem();
        hashAfter.ShouldBe(hashBefore);
    }

    private static async Task<List<string?>> AdminPasswordHashesAsync(IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Set<UserCredential>()
            .Where(credential => credential.Id == SystemIds.AdminUser)
            .Select(credential => credential.PasswordHash)
            .ToListAsync(TestContext.Current.CancellationToken);
    }
}
