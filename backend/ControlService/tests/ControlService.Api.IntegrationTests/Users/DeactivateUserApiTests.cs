using System.Net;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Access;
using ControlService.Domain.Common;
using static ControlService.Api.IntegrationTests.Users.UserTestSupport;

namespace ControlService.Api.IntegrationTests.Users;

public sealed class DeactivateUserApiTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    // #61-T01
    [Fact]
    public async Task A_manager_deactivates_a_user_and_gets_the_new_version() // USR-17, API-03, API-06, CNV-10
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (manager, token) = await SignInAsManagerAsync(client);
        var (_, oldETag) = await ReadUserAsync(client, token, user.Id);

        using var response = await DeactivateAsync(client, token, user.Id, oldETag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var deactivated = await response.ReadJsonAsync();
        deactivated.GetProperty("status").GetString().ShouldBe("inactive");
        deactivated.GetProperty("deactivatedAt").GetDateTimeOffset().ShouldBe(factory.Clock.GetUtcNow());
        deactivated.GetProperty("deactivatedBy").GetGuid().ShouldBe(manager.Id);
        deactivated.GetProperty("deactivatedByName").GetString().ShouldBe(manager.DisplayName);
        deactivated.GetProperty("updatedByName").GetString().ShouldBe(manager.DisplayName);
        var newETag = response.Headers.ETag.ShouldNotBeNull().Tag;
        newETag.ShouldNotBe(oldETag);
        newETag.ShouldBe($"\"{deactivated.GetProperty("version").GetString()}\"");
        var (stored, _) = await ReadUserAsync(client, token, user.Id);
        stored.GetProperty("status").GetString().ShouldBe("inactive");
    }

    // #61-T02
    [Fact]
    public async Task Every_session_of_the_deactivated_person_ends_and_only_theirs() // AUTH-21
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var firstSession = await StartSessionAsync(client, user);
        var secondSession = await StartSessionAsync(client, user);
        var (manager, token) = await SignInAsManagerAsync(client);
        var managerSession = await StartSessionAsync(client, manager);
        var (_, etag) = await ReadUserAsync(client, token, user.Id);

        using var response = await DeactivateAsync(client, token, user.Id, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        foreach (var session in new[] { firstSession, secondSession })
        {
            using var refresh = await client.RefreshAsync(session);
            await refresh.ShouldBeProblemAsync(
                HttpStatusCode.Unauthorized,
                "session_expired",
                "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.");
        }

        using var managerRefresh = await client.RefreshAsync(managerSession);
        managerRefresh.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    // #61-T03
    [Fact]
    public async Task An_old_version_is_refused_without_deactivating_or_ending_the_sessions() // CNV-13, AUTH-21
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var session = await StartSessionAsync(client, user);
        var (_, token) = await SignInAsManagerAsync(client);
        var (_, oldVersion) = await ReadUserAsync(client, token, user.Id);
        var (otherManager, otherToken) = await SignInAsManagerAsync(client);
        using var change = await client.SendWithTokenAsync(
            HttpMethod.Put, UserPath(user.Id), otherToken, NewUserBody(ProfileTestSupport.UniqueSuffix()), oldVersion);
        change.StatusCode.ShouldBe(HttpStatusCode.OK);

        using var response = await DeactivateAsync(client, token, user.Id, oldVersion);

        var problem = await response.ShouldBeProblemAsync(
            HttpStatusCode.Conflict, "concurrency_conflict", ChangedBy(otherManager.DisplayName));
        problem.GetProperty("details").GetProperty("updatedByName").GetString().ShouldBe(otherManager.DisplayName);
        await ShouldHaveStatusAsync(client, token, user.Id, "active");
        using var refresh = await client.RefreshAsync(session);
        refresh.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    // #61-T04
    [Fact]
    public async Task Deactivating_again_is_accepted_and_keeps_the_first_deactivation() // USR-30
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (firstManager, firstToken) = await SignInAsManagerAsync(client);
        var (secondManager, secondToken) = await SignInAsManagerAsync(client);
        var (_, etag) = await ReadUserAsync(client, firstToken, user.Id);
        var firstDeactivation = factory.Clock.GetUtcNow();
        using var first = await DeactivateAsync(client, firstToken, user.Id, etag);
        first.StatusCode.ShouldBe(HttpStatusCode.OK);
        var currentETag = first.Headers.ETag.ShouldNotBeNull().Tag;
        factory.Clock.Advance(TimeSpan.FromMinutes(1));

        using var response = await DeactivateAsync(client, secondToken, user.Id, currentETag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var repeated = await response.ReadJsonAsync();
        repeated.GetProperty("deactivatedAt").GetDateTimeOffset().ShouldBe(firstDeactivation);
        repeated.GetProperty("deactivatedBy").GetGuid().ShouldBe(firstManager.Id);
        repeated.GetProperty("deactivatedByName").GetString().ShouldBe(firstManager.DisplayName);
        repeated.GetProperty("updatedByName").GetString().ShouldBe(secondManager.DisplayName);
        response.Headers.ETag.ShouldNotBeNull().Tag.ShouldNotBe(currentETag);
    }

    // #61-T05
    [Fact]
    public async Task Nobody_deactivates_themselves_whatever_the_version() // USR-19, USR-27, USR-41
    {
        using var client = factory.CreateHttpsClient();
        var (manager, token) = await SignInAsManagerAsync(client);

        using var response = await DeactivateAsync(client, token, manager.Id);

        await response.ShouldBeProblemAsync(
            HttpStatusCode.Conflict, "self_deactivation", "Você não pode desativar o seu próprio acesso.");
        await ShouldHaveStatusAsync(client, token, manager.Id, "active");
    }

    // #61-T06
    [Fact]
    public async Task The_admin_is_refused_as_a_system_record_even_when_asking_for_it() // USR-19, USR-28, USR-41
    {
        await AuthTestSupport.ResetAdminAsync(factory.Services);
        try
        {
            using var client = factory.CreateHttpsClient();
            var admin = new TestUser(SystemIds.AdminUser, "admin", AuthTestSupport.AdminPassword, "Admin");
            var token = await client.SignInForTokenAsync(admin);

            using var response = await DeactivateAsync(client, token, admin.Id);

            await response.ShouldBeProblemAsync(
                HttpStatusCode.Conflict, "system_record", "O usuário Admin é do sistema e não pode ser alterado nem desativado.");
            await ShouldHaveStatusAsync(client, token, admin.Id, "active");
        }
        finally
        {
            await AuthTestSupport.ResetAdminAsync(factory.Services);
        }
    }

    // #61-T07
    [Fact]
    public async Task Deactivating_an_unknown_user_answers_not_found() // API-16
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await DeactivateAsync(client, token, Guid.NewGuid(), "\"1\"");

        await response.ShouldBeProblemAsync(HttpStatusCode.NotFound, "not_found", "Registro não encontrado.");
    }

    // #61-T08
    [Fact]
    public async Task An_editor_on_users_cannot_deactivate_a_user() // PERM-03, PERM-26
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var (_, etag) = await ReadUserAsync(client, token, user.Id);

        using var response = await DeactivateAsync(client, token, user.Id, etag);

        await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden, "forbidden", ProfileTestSupport.Denied);
        await ShouldHaveStatusAsync(client, token, user.Id, "active");
    }

    private static async Task ShouldHaveStatusAsync(HttpClient client, string token, Guid id, string status)
    {
        var (user, _) = await ReadUserAsync(client, token, id);
        user.GetProperty("status").GetString().ShouldBe(status);
    }

    /// <summary>Signs in and returns the value of the refresh cookie, which is what identifies the session.</summary>
    private static async Task<string> StartSessionAsync(HttpClient client, TestUser user)
    {
        using var response = await client.SignInAsync(user.Login, user.Password);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return response.RefreshCookie().ShouldNotBeNull().Value.ToString();
    }

    private static Task<HttpResponseMessage> DeactivateAsync(HttpClient client, string token, Guid id, string? ifMatch = null) =>
        client.SendWithTokenAsync(HttpMethod.Post, $"{UserPath(id)}/deactivate", token, ifMatch: ifMatch);

    private Task<(TestUser User, string Token)> SignInAsManagerAsync(HttpClient client) =>
        ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);
}
