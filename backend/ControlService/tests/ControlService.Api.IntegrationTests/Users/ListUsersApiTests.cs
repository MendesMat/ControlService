using System.Net;
using System.Text.Json;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Access;

namespace ControlService.Api.IntegrationTests.Users;

public sealed class ListUsersApiTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    // #59-T01
    [Fact]
    public async Task The_list_is_paged_and_counted_on_the_server_in_display_name_order() // API-07, CNV-09
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Carla", $"Carla Dias {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} bruno", $"Bruno Lima {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Álvaro", $"Álvaro Reis {marker}");
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);

        using var first = await SearchAsync(client, token, new { search = marker, page = 1, pageSize = 2 });
        using var second = await SearchAsync(client, token, new { search = marker, page = 2, pageSize = 2 });

        first.StatusCode.ShouldBe(HttpStatusCode.OK);
        var firstPage = await first.ReadJsonAsync();
        DisplayNames(firstPage).ShouldBe([$"{marker} Álvaro", $"{marker} bruno"]);
        var secondPage = await second.ReadJsonAsync();
        DisplayNames(secondPage).ShouldBe([$"{marker} Carla"]);
        secondPage.GetProperty("page").GetInt32().ShouldBe(2);
        secondPage.GetProperty("pageSize").GetInt32().ShouldBe(2);
        secondPage.GetProperty("totalCount").GetInt32().ShouldBe(3);
    }

    private static Task<HttpResponseMessage> SearchAsync(HttpClient client, string token, object body) =>
        client.SendWithTokenAsync(HttpMethod.Post, UserTestSupport.SearchPath, token, body);

    private static string[] DisplayNames(JsonElement page) =>
        page.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("displayName").GetString()!).ToArray();
}
