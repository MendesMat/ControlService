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
        (await FoundIdsAsync(client, token, $"elia cardoso {marker}")).ShouldBe([byDisplayName.Id]);
        (await FoundIdsAsync(client, token, $"TRADA.{marker.ToUpperInvariant()}")).ShouldBe([byLogin.Id]);
    }

    // #59-T04
    [Fact]
    public async Task The_search_matches_the_cpf_with_or_without_a_mask_and_only_when_it_is_made_of_digits() // CNV-08, USR-38
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        var cpf = NewFictitiousCpf();
        var user = await UserTestSupport.CreateListedUserAsync(
            factory.Services, $"Com CPF {marker}", $"Com Cpf {marker}", cpf: cpf);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);
        var masked = $"{cpf[..3]}.{cpf[3..6]}.{cpf[6..9]}-{cpf[9..]}";
        var fragment = cpf[3..9];

        (await FoundIdsAsync(client, token, masked)).ShouldContain(user.Id);
        (await FoundIdsAsync(client, token, cpf)).ShouldContain(user.Id);
        (await FoundIdsAsync(client, token, fragment)).ShouldContain(user.Id);
        (await FoundIdsAsync(client, token, $"x{fragment}")).ShouldNotContain(user.Id);
    }

    // #59-T05
    [Fact]
    public async Task The_list_filters_by_status_and_shows_only_active_users_by_default() // USR-20
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        var active = await UserTestSupport.CreateListedUserAsync(factory.Services, $"Ativo {marker}", $"Ativo {marker}");
        var inactive = await UserTestSupport.CreateListedUserAsync(factory.Services, $"Inativo {marker}", $"Inativo {marker}");
        await AuthTestSupport.DeactivateUserAsync(factory.Services, inactive.Id);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);

        (await FoundIdsAsync(client, token, new { search = marker })).ShouldBe([active.Id]);
        (await FoundIdsAsync(client, token, new { search = marker, status = "" })).ShouldBe([active.Id]);
        (await FoundIdsAsync(client, token, new { search = marker, status = "active" })).ShouldBe([active.Id]);
        (await FoundIdsAsync(client, token, new { search = marker, status = "inactive" })).ShouldBe([inactive.Id]);
        (await FoundIdsAsync(client, token, new { search = marker, status = "all" })).ShouldBe([active.Id, inactive.Id]);
    }

    // #59-T06
    [Fact]
    public async Task An_unknown_status_is_refused_under_the_status_field() // USR-39, API-15
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Reader);

        using var response = await SearchAsync(client, token, new { status = "pending" });

        var problem = await response.ShouldBeProblemAsync(
            HttpStatusCode.BadRequest, "validation_failed", ProfileTestSupport.FieldsToFix);
        problem.FieldErrors("status").ShouldBe(["Este filtro de situação não existe. Atualize a página e tente de novo."]);
    }

    // #59-T07
    [Fact]
    public async Task The_paging_defaults_are_page_1_with_10_items_and_values_out_of_range_are_brought_to_the_limit() // API-17
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Reader);

        (await PagingOfAsync(client, token, new { })).ShouldBe((1, 10));
        (await PagingOfAsync(client, token, new { page = 0, pageSize = 500 })).ShouldBe((1, 100));
        (await PagingOfAsync(client, token, new { page = -3, pageSize = 0 })).ShouldBe((1, 1));
    }

    // #59-T08
    [Fact]
    public async Task Someone_denied_on_users_cannot_list_them() // PERM-26
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.PermissionProfiles, AccessLevel.Manager);

        using var response = await SearchAsync(client, token, new { });

        await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden, "forbidden", ProfileTestSupport.Denied);
    }

    // #59-T09
    [Fact]
    public async Task Percent_and_underscore_in_the_search_are_plain_text_and_not_wildcards() // users.md (listing)
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Carla", $"Carla Dias {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Bruno", $"Bruno Lima {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Alvaro", $"Alvaro Reis {marker}");
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);

        foreach (var search in new[] { $"{marker}%", $"{marker}_" })
        {
            using var response = await SearchAsync(client, token, new { search });

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var page = await response.ReadJsonAsync();
            page.GetProperty("totalCount").GetInt32().ShouldBe(0);
            page.GetProperty("items").GetArrayLength().ShouldBe(0);
        }
    }

    // #59-T10
    [Fact]
    public async Task Null_fields_mean_the_defaults() // API-17, USR-20
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        // The name sorts before nearly every other, so a deactivated user would be on the first page if it were not filtered.
        var inactive = await UserTestSupport.CreateListedUserAsync(factory.Services, $"000000000000 Inativo {marker}", $"Inativo {marker}");
        await AuthTestSupport.DeactivateUserAsync(factory.Services, inactive.Id);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Reader);

        using var response = await SearchAsync(
            client, token, new { page = (int?)null, pageSize = (int?)null, search = (string?)null, status = (string?)null });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var page = await response.ReadJsonAsync();
        page.GetProperty("page").GetInt32().ShouldBe(1);
        page.GetProperty("pageSize").GetInt32().ShouldBe(10);
        var items = page.GetProperty("items").EnumerateArray().ToArray();
        items.ShouldNotBeEmpty();
        items.ShouldAllBe(item => item.GetProperty("status").GetString() == "active");
    }

    // #59-T11
    [Fact]
    public async Task A_page_after_the_last_comes_empty_with_the_real_total() // API-17
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Carla", $"Carla Dias {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Bruno", $"Bruno Lima {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Alvaro", $"Alvaro Reis {marker}");
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);

        using var response = await SearchAsync(client, token, new { search = marker, page = 5, pageSize = 2 });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var page = await response.ReadJsonAsync();
        page.GetProperty("items").GetArrayLength().ShouldBe(0);
        page.GetProperty("page").GetInt32().ShouldBe(5);
        page.GetProperty("totalCount").GetInt32().ShouldBe(3);
    }

    // #59-T13
    [Fact]
    public async Task A_very_large_page_number_comes_empty_with_the_real_total() // API-17
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Carla", $"Carla Dias {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Bruno", $"Bruno Lima {marker}");
        await UserTestSupport.CreateListedUserAsync(factory.Services, $"{marker} Alvaro", $"Alvaro Reis {marker}");
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Manager);

        using var response = await SearchAsync(client, token, new { search = marker, page = int.MaxValue, pageSize = 100 });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var page = await response.ReadJsonAsync();
        page.GetProperty("items").GetArrayLength().ShouldBe(0);
        page.GetProperty("page").GetInt32().ShouldBe(int.MaxValue);
        page.GetProperty("totalCount").GetInt32().ShouldBe(3);
    }

    // #59-T12
    [Fact]
    public async Task A_reader_on_users_can_list_them() // PERM-03
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Reader);

        using var response = await SearchAsync(client, token, new { });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.ReadJsonAsync()).EnumerateObject().Select(property => property.Name).Order().ShouldBe(
            ["items", "page", "pageSize", "totalCount"]);
    }

    private static async Task<(int Page, int PageSize)> PagingOfAsync(HttpClient client, string token, object body)
    {
        using var response = await SearchAsync(client, token, body);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var page = await response.ReadJsonAsync();
        return (page.GetProperty("page").GetInt32(), page.GetProperty("pageSize").GetInt32());
    }

    /// <summary>A CPF with valid check digits that belongs to nobody known: the rest of the assembly uses
    /// 52998224725, and a CPF is not unique (USR-08), so each test makes its own.</summary>
    private static string NewFictitiousCpf()
    {
        while (true)
        {
            var digits = new int[11];
            for (var i = 0; i < 9; i++)
            {
                digits[i] = Random.Shared.Next(10);
            }

            digits[9] = CheckDigit(digits, 9, firstWeight: 10);
            digits[10] = CheckDigit(digits, 10, firstWeight: 11);
            if (digits.Distinct().Count() > 1)
            {
                return string.Concat(digits);
            }
        }
    }

    private static int CheckDigit(int[] digits, int count, int firstWeight)
    {
        var sum = 0;
        for (var i = 0; i < count; i++)
        {
            sum += digits[i] * (firstWeight - i);
        }

        var remainder = sum * 10 % 11;
        return remainder == 10 ? 0 : remainder;
    }

    private static Task<Guid[]> FoundIdsAsync(HttpClient client, string token, string search) =>
        FoundIdsAsync(client, token, new { search });

    private static async Task<Guid[]> FoundIdsAsync(HttpClient client, string token, object body)
    {
        using var response = await SearchAsync(client, token, body);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await response.ReadJsonAsync()).GetProperty("items").EnumerateArray()
            .Select(item => item.GetProperty("id").GetGuid()).ToArray();
    }

    private static Task<HttpResponseMessage> SearchAsync(HttpClient client, string token, object body) =>
        client.SendWithTokenAsync(HttpMethod.Post, UserTestSupport.SearchPath, token, body);

    private static string[] DisplayNames(JsonElement page) =>
        page.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("displayName").GetString()!).ToArray();
}
