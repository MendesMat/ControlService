using System.Net;
using System.Text.Json;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Access;
using ControlService.Domain.Common;
using Microsoft.Extensions.Logging;
using static ControlService.Api.IntegrationTests.Users.UserTestSupport;

namespace ControlService.Api.IntegrationTests.Users;

public sealed class ResetUserPasswordApiTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private const string WrongPassword = "senha-errada-123";
    private const string SessionExpired = "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.";

    // #62-T01
    [Fact]
    public async Task A_manager_resets_the_password_and_the_next_sign_in_requires_a_change() // AUTH-29, AUTH-14
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ResetPasswordAsync(client, token, user.Id);

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken)).ShouldBeEmpty();
        await ShouldSignInWithTheTemporaryPasswordAsync(client, user.Login);
        using var oldPassword = await client.SignInAsync(user.Login, user.Password);
        await oldPassword.ShouldBeProblemAsync(HttpStatusCode.Unauthorized, "invalid_credentials", "Login ou senha incorretos.");
    }

    // #62-T02
    [Fact]
    public async Task Every_session_of_the_person_ends_and_only_theirs() // AUTH-29
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var firstSession = await StartSessionAsync(client, user);
        var secondSession = await StartSessionAsync(client, user);
        var (manager, token) = await SignInAsManagerAsync(client);
        var managerSession = await StartSessionAsync(client, manager);

        using var response = await ResetPasswordAsync(client, token, user.Id);

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        await ShouldHaveEndedAsync(client, firstSession);
        await ShouldHaveEndedAsync(client, secondSession);
        using var managerRefresh = await client.RefreshAsync(managerSession);
        managerRefresh.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    // #62-T03
    [Fact]
    public async Task An_active_lockout_is_cleared() // AUTH-29, AUTH-08
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        await FailToSignInAsync(client, user.Login, times: 4);
        using var fifthFailure = await client.SignInAsync(user.Login, WrongPassword);
        fifthFailure.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
        (await fifthFailure.ReadJsonAsync()).GetProperty("code").GetString().ShouldBe("locked_out");
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ResetPasswordAsync(client, token, user.Id);

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        await ShouldSignInWithTheTemporaryPasswordAsync(client, user.Login);
    }

    // #62-T04
    [Fact]
    public async Task The_count_of_wrong_passwords_starts_again() // AUTH-29, AUTH-08
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        await FailToSignInAsync(client, user.Login, times: 4);
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ResetPasswordAsync(client, token, user.Id);

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        await FailToSignInAsync(client, user.Login, times: 1);
    }

    // #62-T05
    [Fact]
    public async Task The_record_its_version_and_its_authorship_do_not_change() // AUTH-29, AUTH-19
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);
        var (before, _) = await ReadUserAsync(client, token, user.Id);
        factory.Clock.Advance(TimeSpan.FromMinutes(1));

        using var response = await ResetPasswordAsync(client, token, user.Id);

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        var (after, _) = await ReadUserAsync(client, token, user.Id);
        foreach (var field in new[] { "version", "updatedAt", "updatedBy" })
        {
            after.GetProperty(field).GetString().ShouldBe(before.GetProperty(field).GetString(), field);
        }
    }

    // #62-T06
    [Fact]
    public async Task The_password_of_a_deactivated_user_is_reset_without_reactivating_them() // AUTH-32
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await AuthTestSupport.DeactivateUserAsync(factory.Services, user.Id);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ResetPasswordAsync(client, token, user.Id);

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        var (stored, etag) = await ReadUserAsync(client, token, user.Id);
        stored.GetProperty("status").GetString().ShouldBe("inactive");
        using var whileInactive = await client.SignInAsync(user.Login, TemporaryPassword);
        await whileInactive.ShouldBeProblemAsync(
            HttpStatusCode.Forbidden, "account_inactive", "Este acesso está desativado. Fale com o responsável pelo sistema.");
        using var reactivation = await client.SendWithTokenAsync(
            HttpMethod.Post, $"{UserPath(user.Id)}/reactivate", token, ifMatch: etag);
        reactivation.StatusCode.ShouldBe(HttpStatusCode.OK);
        await ShouldSignInWithTheTemporaryPasswordAsync(client, user.Login);
    }

    // #62-T07
    [Theory]
    [InlineData("{}")]
    [InlineData("""{ "temporaryPassword": null }""")]
    [InlineData("""{ "temporaryPassword": "" }""")]
    public async Task A_missing_null_or_empty_temporary_password_is_refused(string body) // USR-35
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ResetPasswordAsync(client, token, user.Id, JsonSerializer.Deserialize<JsonElement>(body));

        var problem = await response.ShouldBeProblemAsync(
            HttpStatusCode.BadRequest, "validation_failed", ProfileTestSupport.FieldsToFix);
        problem.FieldErrors("temporaryPassword").ShouldBe(["Informe a senha temporária."]);
    }

    // #62-T08
    [Fact]
    public async Task A_temporary_password_with_7_characters_is_refused_and_the_old_one_stays() // USR-35, AUTH-16
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ResetPasswordAsync(client, token, user.Id, new { temporaryPassword = "1234567" });

        var problem = await response.ShouldBeProblemAsync(
            HttpStatusCode.BadRequest, "validation_failed", ProfileTestSupport.FieldsToFix);
        problem.FieldErrors("temporaryPassword").ShouldBe(["A senha precisa ter pelo menos 8 caracteres."]);
        await ShouldStillSignInAsync(client, user);
    }

    // #62-T09
    [Fact]
    public async Task The_password_of_the_admin_is_never_reset_even_when_asking_for_it() // AUTH-15, USR-28
    {
        await AuthTestSupport.ResetAdminAsync(factory.Services);
        try
        {
            using var client = factory.CreateHttpsClient();
            var admin = new TestUser(SystemIds.AdminUser, "admin", AuthTestSupport.AdminPassword, "Admin");
            var token = await client.SignInForTokenAsync(admin);

            using var response = await ResetPasswordAsync(client, token, admin.Id);

            await response.ShouldBeProblemAsync(
                HttpStatusCode.Conflict, "system_record", "O usuário Admin é do sistema e não pode ser alterado nem desativado.");
            await ShouldStillSignInAsync(client, admin);
        }
        finally
        {
            await AuthTestSupport.ResetAdminAsync(factory.Services);
        }
    }

    // #62-T10
    [Fact]
    public async Task A_manager_resets_their_own_password() // AUTH-31
    {
        using var client = factory.CreateHttpsClient();
        var (manager, token) = await SignInAsManagerAsync(client);
        var session = await StartSessionAsync(client, manager);

        using var response = await ResetPasswordAsync(client, token, manager.Id);

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        await ShouldHaveEndedAsync(client, session);
        await ShouldSignInWithTheTemporaryPasswordAsync(client, manager.Login);
    }

    // #62-T11
    [Fact]
    public async Task Resetting_the_password_of_an_unknown_user_answers_not_found() // API-16
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ResetPasswordAsync(client, token, Guid.NewGuid());

        await response.ShouldBeProblemAsync(HttpStatusCode.NotFound, "not_found", "Registro não encontrado.");
    }

    // #62-T12
    [Fact]
    public async Task An_editor_on_users_cannot_reset_a_password() // PERM-03, PERM-26
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);

        using var response = await ResetPasswordAsync(client, token, user.Id);

        await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden, "forbidden", ProfileTestSupport.Denied);
        await ShouldStillSignInAsync(client, user);
    }

    // #62-T13
    [Fact]
    public async Task A_token_of_a_session_ended_by_the_reset_cannot_change_the_password() // AUTH-34
    {
        const string NewPassword = "nova-senha-pessoa-1";
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var oldToken = await client.SignInForTokenAsync(user);
        var (_, token) = await SignInAsManagerAsync(client);
        using var reset = await ResetPasswordAsync(client, token, user.Id);
        reset.StatusCode.ShouldBe(HttpStatusCode.NoContent);

        using var response = await client.PostWithTokenAsync(
            "/api/v1/auth/change-password", oldToken, new { password = NewPassword, passwordConfirmation = NewPassword });

        await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized, "session_expired", SessionExpired);
        await ShouldSignInWithTheTemporaryPasswordAsync(client, user.Login);
    }

    // #62-T14
    [Fact]
    public async Task Resetting_a_password_writes_no_password_to_the_logs() // AUTH-20
    {
        const string SecretPassword = "senha-secreta-9";
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        var logs = new CapturingLoggerProvider();
        using var logged = factory.WithWebHostBuilder(builder => LoggingTestSupport.CaptureEveryLevel(builder, logs));
        using var client = LoggingTestSupport.CreateHttpsClient(logged);
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ResetPasswordAsync(client, token, user.Id, new { temporaryPassword = SecretPassword });

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        // Below Information is where frameworks write their diagnostics: the capture must really reach it.
        logs.Lines.ShouldContain(line => line.StartsWith($"{LogLevel.Debug} ", StringComparison.Ordinal));
        logs.Lines.ShouldNotContain(line => line.Contains(SecretPassword, StringComparison.Ordinal));
    }

    private static Task<HttpResponseMessage> ResetPasswordAsync(HttpClient client, string token, Guid id) =>
        ResetPasswordAsync(client, token, id, new { temporaryPassword = TemporaryPassword });

    private static Task<HttpResponseMessage> ResetPasswordAsync(HttpClient client, string token, Guid id, object body) =>
        client.PostWithTokenAsync($"{UserPath(id)}/reset-password", token, body);

    private static async Task FailToSignInAsync(HttpClient client, string login, int times)
    {
        for (var attempt = 1; attempt <= times; attempt++)
        {
            using var response = await client.SignInAsync(login, WrongPassword);
            await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized, "invalid_credentials", "Login ou senha incorretos.");
        }
    }

    private static async Task ShouldHaveEndedAsync(HttpClient client, string session)
    {
        using var refresh = await client.RefreshAsync(session);
        await refresh.ShouldBeProblemAsync(HttpStatusCode.Unauthorized, "session_expired", SessionExpired);
    }

    private static async Task ShouldStillSignInAsync(HttpClient client, TestUser user)
    {
        using var response = await client.SignInAsync(user.Login, user.Password);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    private static async Task ShouldSignInWithTheTemporaryPasswordAsync(HttpClient client, string login)
    {
        using var response = await client.SignInAsync(login, TemporaryPassword);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.ReadJsonAsync()).GetProperty("mustChangePassword").GetBoolean().ShouldBeTrue();
    }

    private Task<(TestUser User, string Token)> SignInAsManagerAsync(HttpClient client) =>
        ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);
}
