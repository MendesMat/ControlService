using System.Net;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Access;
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

    private static Task<HttpResponseMessage> DeactivateAsync(HttpClient client, string token, Guid id, string? ifMatch = null) =>
        client.SendWithTokenAsync(HttpMethod.Post, $"{UserPath(id)}/deactivate", token, ifMatch: ifMatch);

    private Task<(TestUser User, string Token)> SignInAsManagerAsync(HttpClient client) =>
        ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);
}
