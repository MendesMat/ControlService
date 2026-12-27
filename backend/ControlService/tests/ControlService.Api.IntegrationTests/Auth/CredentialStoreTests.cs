using ControlService.Application.Auth;
using ControlService.Application.Auth.SignIn;
using ControlService.Application.Common;
using ControlService.Infrastructure.Auth;
using ControlService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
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
        // One scope per step, as each request of the API has its own context.
        await InAnotherRequestAsync(store => FailAsync(store, user.Id, 4));
        await InAnotherRequestAsync(async store =>
            (await store.CheckPasswordAsync(user.Id, user.Password, TestContext.Current.CancellationToken))
                .Outcome.ShouldBe(CredentialCheckOutcome.Succeeded));

        await InAnotherRequestAsync(async store =>
            (await FailAsync(store, user.Id, 4)).ShouldAllBe(outcome => outcome == CredentialCheckOutcome.Failed));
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

        await InAnotherRequestAsync(other => other.ReplacePasswordAsync(
            user.Id, "senha-nova-123", check.SecurityStamp!, TestContext.Current.CancellationToken));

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

    // #120-T07
    [Fact]
    public async Task Sign_in_crossed_by_a_reset_is_refused_after_a_wrong_password() // AUTH-35
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        var signIn = scope.ServiceProvider.GetRequiredService<ICommandHandler<SignInCommand, SessionGrant>>();
        // Leaves the credential tracked by this context, as the password check of a sign-in does before the reset lands.
        await FailAsync(store, user.Id, 1);
        await InAnotherRequestAsync(other =>
            other.ResetPasswordAsync(user.Id, "senha-temporaria-2", TestContext.Current.CancellationToken));

        var result = await signIn.Handle(new SignInCommand(user.Login, user.Password), TestContext.Current.CancellationToken);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("invalid_credentials");
        result.Error.Message.ShouldBe("Login ou senha incorretos.");
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Set<UserSession>().AnyAsync(session => session.UserId == user.Id, TestContext.Current.CancellationToken))
            .ShouldBeFalse();
    }

    // #123-T03
    [Fact]
    public async Task New_password_is_not_saved_when_another_request_reset_the_password_after_the_read() // AUTH-35
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        var stamp = await store.GetSecurityStampAsync(user.Id, TestContext.Current.CancellationToken);
        // Leaves the credential tracked by this context, as the password change does before it saves.
        await store.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken);
        await InAnotherRequestAsync(other =>
            other.ResetPasswordAsync(user.Id, "senha-temporaria-2", TestContext.Current.CancellationToken));

        var newStamp = await store.ReplacePasswordAsync(
            user.Id, "senha-nova-123", stamp!, TestContext.Current.CancellationToken);

        newStamp.ShouldBeNull();
        await InAnotherRequestAsync(async other =>
        {
            (await other.IsCurrentPasswordAsync(user.Id, "senha-temporaria-2", TestContext.Current.CancellationToken))
                .ShouldBeTrue();
            (await other.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeTrue();
        });
    }

    // #123-T04
    [Fact]
    public async Task New_password_is_saved_even_when_another_request_got_the_password_wrong_after_the_read() // AUTH-14
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        await using var scope = factory.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        var stamp = await store.GetSecurityStampAsync(user.Id, TestContext.Current.CancellationToken);
        await store.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken);
        await InAnotherRequestAsync(other => FailAsync(other, user.Id, 1));

        var newStamp = await store.ReplacePasswordAsync(
            user.Id, "senha-nova-123", stamp!, TestContext.Current.CancellationToken);

        newStamp.ShouldNotBeNull();
        newStamp.ShouldNotBe(stamp);
        await InAnotherRequestAsync(async other =>
        {
            (await other.GetSecurityStampAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBe(newStamp);
            (await other.IsCurrentPasswordAsync(user.Id, "senha-nova-123", TestContext.Current.CancellationToken))
                .ShouldBeTrue();
            (await other.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeFalse();
        });
    }

    // #123-T05
    [Fact]
    public async Task Sign_in_in_progress_that_fails_after_the_change_keeps_the_new_password() // AUTH-14
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        await using var scope = factory.Services.CreateAsyncScope();
        var signIn = scope.ServiceProvider.GetRequiredService<ICredentialStore>();
        // The sign-in in progress read the credential, old password included, before the change.
        await signIn.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken);
        await InAnotherRequestAsync(async other =>
        {
            var stamp = await other.GetSecurityStampAsync(user.Id, TestContext.Current.CancellationToken);
            await other.ReplacePasswordAsync(user.Id, "senha-nova-123", stamp!, TestContext.Current.CancellationToken);
        });

        await FailAsync(signIn, user.Id, 1);

        await InAnotherRequestAsync(async other =>
        {
            (await other.IsCurrentPasswordAsync(user.Id, "senha-nova-123", TestContext.Current.CancellationToken))
                .ShouldBeTrue();
            (await other.IsCurrentPasswordAsync(user.Id, user.Password, TestContext.Current.CancellationToken))
                .ShouldBeFalse();
            (await other.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeFalse();
        });
    }

    private async Task<TestUser> CreateUserWithTemporaryPasswordAsync()
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await AuthTestSupport.RequirePasswordChangeAsync(factory.Services, user.Id);
        return user;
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
