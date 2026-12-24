using System.Net;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Access;
using static ControlService.Api.IntegrationTests.Users.UserTestSupport;

namespace ControlService.Api.IntegrationTests.Users;

public sealed class ReactivateUserApiTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    // #61-T09
    [Fact]
    public async Task A_manager_reactivates_a_user_who_signs_in_with_the_same_password() // USR-18, API-06, CNV-10
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await AuthTestSupport.DeactivateUserAsync(factory.Services, user.Id);
        using var client = factory.CreateHttpsClient();
        var (manager, token) = await SignInAsManagerAsync(client);
        var (_, oldETag) = await ReadUserAsync(client, token, user.Id);

        using var response = await ReactivateAsync(client, token, user.Id, oldETag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var reactivated = await response.ReadJsonAsync();
        reactivated.GetProperty("status").GetString().ShouldBe("active");
        reactivated.GetProperty("deactivatedAt").GetString().ShouldBe(string.Empty);
        reactivated.GetProperty("deactivatedBy").GetString().ShouldBe(string.Empty);
        reactivated.GetProperty("deactivatedByName").GetString().ShouldBe(string.Empty);
        reactivated.GetProperty("updatedByName").GetString().ShouldBe(manager.DisplayName);
        var newETag = response.Headers.ETag.ShouldNotBeNull().Tag;
        newETag.ShouldNotBe(oldETag);
        newETag.ShouldBe($"\"{reactivated.GetProperty("version").GetString()}\"");
        using var signIn = await client.SignInAsync(user.Login, user.Password);
        signIn.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await signIn.ReadJsonAsync()).GetProperty("mustChangePassword").GetBoolean().ShouldBeFalse();
    }

    // #61-T10
    [Fact]
    public async Task A_person_reactivated_with_a_temporary_password_must_still_replace_it() // USR-18, AUTH-14
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await AuthTestSupport.RequirePasswordChangeAsync(factory.Services, user.Id);
        await AuthTestSupport.DeactivateUserAsync(factory.Services, user.Id);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);
        var (_, etag) = await ReadUserAsync(client, token, user.Id);

        using var response = await ReactivateAsync(client, token, user.Id, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        using var signIn = await client.SignInAsync(user.Login, user.Password);
        signIn.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await signIn.ReadJsonAsync()).GetProperty("mustChangePassword").GetBoolean().ShouldBeTrue();
    }

    // #61-T11
    [Fact]
    public async Task A_user_who_is_not_deactivated_is_refused_whatever_the_version() // USR-29, USR-41
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ReactivateAsync(client, token, user.Id);

        await response.ShouldBeProblemAsync(
            HttpStatusCode.Conflict, "not_inactive", "Só é possível reativar um acesso desativado.");
    }

    // #61-T12
    [Fact]
    public async Task An_old_version_is_refused_and_the_user_stays_deactivated() // CNV-13
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);
        var (_, oldVersion) = await ReadUserAsync(client, token, user.Id);
        var (otherManager, otherToken) = await SignInAsManagerAsync(client);
        using var deactivation = await DeactivateAsync(client, otherToken, user.Id, oldVersion);
        deactivation.StatusCode.ShouldBe(HttpStatusCode.OK);

        using var response = await ReactivateAsync(client, token, user.Id, oldVersion);

        var problem = await response.ShouldBeProblemAsync(
            HttpStatusCode.Conflict, "concurrency_conflict", ChangedBy(otherManager.DisplayName));
        problem.GetProperty("details").GetProperty("updatedByName").GetString().ShouldBe(otherManager.DisplayName);
        await ShouldHaveStatusAsync(client, token, user.Id, "inactive");
    }

    // #61-T13
    [Fact]
    public async Task Reactivating_an_unknown_user_answers_not_found() // API-16
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await SignInAsManagerAsync(client);

        using var response = await ReactivateAsync(client, token, Guid.NewGuid(), "\"1\"");

        await response.ShouldBeProblemAsync(HttpStatusCode.NotFound, "not_found", "Registro não encontrado.");
    }

    // #61-T14
    [Fact]
    public async Task An_editor_on_users_cannot_reactivate_a_user() // PERM-03, PERM-26
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await AuthTestSupport.DeactivateUserAsync(factory.Services, user.Id);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var (_, etag) = await ReadUserAsync(client, token, user.Id);

        using var response = await ReactivateAsync(client, token, user.Id, etag);

        await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden, "forbidden", ProfileTestSupport.Denied);
        await ShouldHaveStatusAsync(client, token, user.Id, "inactive");
    }

    private static Task<HttpResponseMessage> ReactivateAsync(HttpClient client, string token, Guid id, string? ifMatch = null) =>
        client.SendWithTokenAsync(HttpMethod.Post, $"{UserPath(id)}/reactivate", token, ifMatch: ifMatch);

    private Task<(TestUser User, string Token)> SignInAsManagerAsync(HttpClient client) =>
        ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);
}
