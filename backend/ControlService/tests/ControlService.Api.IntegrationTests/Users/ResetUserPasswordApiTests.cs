using System.Net;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Access;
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

    private static async Task ShouldSignInWithTheTemporaryPasswordAsync(HttpClient client, string login)
    {
        using var response = await client.SignInAsync(login, TemporaryPassword);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.ReadJsonAsync()).GetProperty("mustChangePassword").GetBoolean().ShouldBeTrue();
    }

    private Task<(TestUser User, string Token)> SignInAsManagerAsync(HttpClient client) =>
        ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);
}
