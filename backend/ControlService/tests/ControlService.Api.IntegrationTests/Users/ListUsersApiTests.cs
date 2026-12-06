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

    // #59-T02
    [Fact]
    public async Task Each_item_has_only_the_list_fields_with_the_profile_names() // LGPD, USR-22, CNV-09
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        var withProfiles = await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Com perfis", $"Com Perfis {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Sem perfil", $"Sem Perfil {marker}");
        var zeta = await ProfileTestSupport.CreateProfileAsync(factory.Services, $"Zeta {marker}");
        var alamo = await ProfileTestSupport.CreateProfileAsync(factory.Services, $"álamo {marker}");
        await ProfileTestSupport.AssignProfileAsync(factory.Services, withProfiles.Id, zeta);
        await ProfileTestSupport.AssignProfileAsync(factory.Services, withProfiles.Id, alamo);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);

        using var response = await SearchAsync(client, token, new { search = marker });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var items = (await response.ReadJsonAsync()).GetProperty("items").EnumerateArray().ToArray();
        items.Length.ShouldBe(2);
        var first = items[0];
        first.EnumerateObject().Select(property => property.Name).Order().ShouldBe(
            ["displayName", "fullName", "id", "isSystem", "login", "profileNames", "status"]);
        first.GetProperty("id").GetGuid().ShouldBe(withProfiles.Id);
        first.GetProperty("status").GetString().ShouldBe("active");
        first.GetProperty("isSystem").GetBoolean().ShouldBeFalse();
        first.GetProperty("profileNames").EnumerateArray().Select(name => name.GetString()).ShouldBe(
            [$"álamo {marker}", $"Zeta {marker}"]);
        items[1].GetProperty("profileNames").GetArrayLength().ShouldBe(0);
    }

    // #59-T03
    [Fact]
    public async Task The_search_looks_in_the_full_name_the_display_name_and_the_login_ignoring_accents_and_case() // CNV-09
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        var byFullName = await UserTestSupport.CreateListedUserAsync(
            factory.Services, $"Quim {marker}", $"Joaquim Fernández {marker}", login: $"a{marker}");
        var byDisplayName = await UserTestSupport.CreateListedUserAsync(
            factory.Services, $"Zélia Cardoso {marker}", $"Maria Silva {marker}", login: $"b{marker}");
        var byLogin = await UserTestSupport.CreateListedUserAsync(
            factory.Services, $"Pedro {marker}", $"Pedro Alves {marker}", login: $"entrada.{marker}");
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);

        (await FoundIdsAsync(client, token, $"  FERNANDEZ {marker.ToUpperInvariant()} ")).ShouldBe([byFullName.Id]);
        (await FoundIdsAsync(client, token, $"zelia cardoso {marker}")).ShouldBe([byDisplayName.Id]);
        (await FoundIdsAsync(client, token, $"ENTRADA.{marker.ToUpperInvariant()}")).ShouldBe([byLogin.Id]);
    }

    private static async Task<Guid[]> FoundIdsAsync(HttpClient client, string token, string search)
    {
        using var response = await SearchAsync(client, token, new { search });
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await response.ReadJsonAsync()).GetProperty("items").EnumerateArray()
            .Select(item => item.GetProperty("id").GetGuid()).ToArray();
    }

    private static Task<HttpResponseMessage> SearchAsync(HttpClient client, string token, object body) =>
        client.SendWithTokenAsync(HttpMethod.Post, UserTestSupport.SearchPath, token, body);

    private static string[] DisplayNames(JsonElement page) =>
        page.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("displayName").GetString()!).ToArray();
}
