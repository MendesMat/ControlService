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

    private static Task<HttpResponseMessage> ReactivateAsync(HttpClient client, string token, Guid id, string? ifMatch = null) =>
        client.SendWithTokenAsync(HttpMethod.Post, $"{UserPath(id)}/reactivate", token, ifMatch: ifMatch);

    private Task<(TestUser User, string Token)> SignInAsManagerAsync(HttpClient client) =>
        ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);
}
