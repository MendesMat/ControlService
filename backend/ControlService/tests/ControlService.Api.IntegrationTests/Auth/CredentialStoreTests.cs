using ControlService.Application.Auth;
using Microsoft.Extensions.DependencyInjection;

namespace ControlService.Api.IntegrationTests.Auth;

public sealed class CredentialStoreTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private const string WrongPassword = "senha-errada-123";

    [Fact]
    public async Task Credential_store_locks_the_login_on_the_fifth_consecutive_failure() // AUTH-08
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();

        for (var attempt = 1; attempt <= 4; attempt++)
        {
            var failure = await store.CheckPasswordAsync(user.Id, WrongPassword, TestContext.Current.CancellationToken);
            failure.Outcome.ShouldBe(CredentialCheckOutcome.Failed);
        }

        var fifth = await store.CheckPasswordAsync(user.Id, WrongPassword, TestContext.Current.CancellationToken);

        fifth.Outcome.ShouldBe(CredentialCheckOutcome.LockedOut);
        fifth.LockoutEnd.ShouldBe(factory.Clock.GetUtcNow().AddMinutes(15));
    }

    [Fact]
    public async Task Lockout_ends_after_the_configured_minutes() // AUTH-08
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        await FailAsync(store, user.Id, 5);
        (await store.CheckPasswordAsync(user.Id, user.Password, TestContext.Current.CancellationToken))
            .Outcome.ShouldBe(CredentialCheckOutcome.LockedOut);

        factory.Clock.Advance(TimeSpan.FromMinutes(15));

        (await store.CheckPasswordAsync(user.Id, user.Password, TestContext.Current.CancellationToken))
            .Outcome.ShouldBe(CredentialCheckOutcome.Succeeded);
    }

    [Fact]
    public async Task A_successful_check_resets_the_failure_count() // AUTH-08
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        await FailAsync(store, user.Id, 4);
        (await store.CheckPasswordAsync(user.Id, user.Password, TestContext.Current.CancellationToken))
            .Outcome.ShouldBe(CredentialCheckOutcome.Succeeded);

        var outcomes = await FailAsync(store, user.Id, 4);

        outcomes.ShouldAllBe(outcome => outcome == CredentialCheckOutcome.Failed);
    }

    // #120-T04
    [Fact]
    public async Task Reset_made_by_another_request_after_the_check_leaves_the_stamp_outdated() // AUTH-35
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        var check = await store.CheckPasswordAsync(user.Id, user.Password, TestContext.Current.CancellationToken);

        await InAnotherRequestAsync(other =>
            other.ResetPasswordAsync(user.Id, "senha-temporaria-2", TestContext.Current.CancellationToken));

        (await store.IsCurrentSecurityStampAsync(user.Id, check.SecurityStamp!, TestContext.Current.CancellationToken))
            .ShouldBeFalse();
    }

    // #120-T05
    [Fact]
    public async Task Password_change_made_by_another_request_after_the_check_leaves_the_stamp_outdated() // AUTH-35
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        var check = await store.CheckPasswordAsync(user.Id, user.Password, TestContext.Current.CancellationToken);

        await InAnotherRequestAsync(other =>
            other.ReplacePasswordAsync(user.Id, "senha-nova-123", TestContext.Current.CancellationToken));

        (await store.IsCurrentSecurityStampAsync(user.Id, check.SecurityStamp!, TestContext.Current.CancellationToken))
            .ShouldBeFalse();
    }

    // #120-T06
    [Fact]
    public async Task Wrong_password_in_another_request_keeps_the_stamp_current() // AUTH-08, AUTH-35
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        var check = await store.CheckPasswordAsync(user.Id, user.Password, TestContext.Current.CancellationToken);

        await InAnotherRequestAsync(other =>
            other.CheckPasswordAsync(user.Id, WrongPassword, TestContext.Current.CancellationToken));

        (await store.IsCurrentSecurityStampAsync(user.Id, check.SecurityStamp!, TestContext.Current.CancellationToken))
            .ShouldBeTrue();
    }

    private async Task InAnotherRequestAsync(Func<ICredentialStore, Task> action)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        await action(scope.ServiceProvider.GetRequiredService<ICredentialStore>());
    }

    private static async Task<List<CredentialCheckOutcome>> FailAsync(ICredentialStore store, Guid userId, int attempts)
    {
        var outcomes = new List<CredentialCheckOutcome>();
        for (var attempt = 1; attempt <= attempts; attempt++)
        {
            outcomes.Add((await store.CheckPasswordAsync(userId, WrongPassword, TestContext.Current.CancellationToken)).Outcome);
        }

        return outcomes;
    }
}
