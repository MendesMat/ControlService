using System.Net;
using System.Text.Json;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Access;
using ControlService.Domain.Common;
using Microsoft.Extensions.Logging;

namespace ControlService.Api.IntegrationTests.Users;

public sealed class UpdateUserApiTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    // #60-T03
    [Fact]
    public async Task An_editor_changes_every_field_and_gets_the_new_version() // API-03, API-06, CNV-07, CNV-10
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (creator, creatorToken) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var (id, oldETag) = await RegisterAsync(client, creatorToken, UserTestSupport.NewUserBody(ProfileTestSupport.UniqueSuffix()));
        var (editor, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, ChangedBody(marker), oldETag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var user = await response.ReadJsonAsync();
        var newETag = response.Headers.ETag.ShouldNotBeNull().Tag;
        newETag.ShouldBe($"\"{user.GetProperty("version").GetString()}\"");
        newETag.ShouldNotBe(oldETag);
        user.GetProperty("id").GetGuid().ShouldBe(id);
        user.GetProperty("login").GetString().ShouldBe($"bia.{marker}");
        user.GetProperty("email").GetString().ShouldBe($"bia.{marker}@example.com");
        user.GetProperty("fullName").GetString().ShouldBe($"Beatriz Lima {marker}");
        user.GetProperty("displayName").GetString().ShouldBe($"Bia {marker}");
        user.GetProperty("cpf").GetString().ShouldBe("11144477735");
        user.GetProperty("rg").GetString().ShouldBe("98.765.432-1");
        user.GetProperty("birthDate").GetString().ShouldBe("1985-12-03");
        user.GetProperty("bloodType").GetString().ShouldBe("AB-");
        user.GetProperty("phone").GetString().ShouldBe("1133334444");
        var address = user.GetProperty("address");
        address.GetProperty("cep").GetString().ShouldBe("01310100");
        address.GetProperty("street").GetString().ShouldBe("Avenida Paulista");
        address.GetProperty("number").GetString().ShouldBe("S/N");
        address.GetProperty("complement").GetString().ShouldBe("apto 101");
        address.GetProperty("district").GetString().ShouldBe("Bela Vista");
        address.GetProperty("city").GetString().ShouldBe("São Paulo");
        var emergencyContact = user.GetProperty("emergencyContact");
        emergencyContact.GetProperty("name").GetString().ShouldBe("Clara Lima");
        emergencyContact.GetProperty("relationship").GetString().ShouldBe("mãe");
        emergencyContact.GetProperty("phone").GetString().ShouldBe("11955556666");
        user.GetProperty("createdByName").GetString().ShouldBe(creator.DisplayName);
        user.GetProperty("updatedBy").GetGuid().ShouldBe(editor.Id);
        user.GetProperty("updatedByName").GetString().ShouldBe(editor.DisplayName);

        // Every field again, now as the database has it.
        var (stored, _) = await ReadUserAsync(client, token, id);
        stored.GetRawText().ShouldBe(user.GetRawText());
    }

    // #60-T04
    [Fact]
    public async Task Optional_fields_left_out_become_empty() // CNV-03, USR-21
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        var profileId = await ProfileTestSupport.CreateProfileAsync(factory.Services, $"Vendas {marker}");
        using var client = factory.CreateHttpsClient();
        var original = UserTestSupport.NewUserBody(marker);
        original["profileIds"] = new[] { profileId };
        var (token, id, etag) = await RegisterAsEditorAsync(client, original);
        var body = new { login = $"ana.{marker}", fullName = $"Ana Paula Souza {marker}", displayName = $"Ana {marker}" };

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var user = await response.ReadJsonAsync();
        foreach (var optional in new[] { "email", "cpf", "rg", "birthDate", "bloodType", "phone" })
        {
            user.GetProperty(optional).GetString().ShouldBe(string.Empty, optional);
        }

        foreach (var part in new[] { "cep", "street", "number", "complement", "district", "city" })
        {
            user.GetProperty("address").GetProperty(part).GetString().ShouldBe(string.Empty, $"address.{part}");
        }

        foreach (var part in new[] { "name", "relationship", "phone" })
        {
            user.GetProperty("emergencyContact").GetProperty(part).GetString().ShouldBe(string.Empty, $"emergencyContact.{part}");
        }

        user.GetProperty("profileIds").GetArrayLength().ShouldBe(0);
    }

    // #60-T05
    [Fact]
    public async Task Fields_only_the_server_decides_are_ignored() // CNV-10, AUTH-19
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (token, id, etag) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(marker));
        var (before, _) = await ReadUserAsync(client, token, id);
        var body = UserTestSupport.NewUserBody(marker);
        body["id"] = Guid.NewGuid();
        body["status"] = "inactive";
        body["isSystem"] = true;
        body["createdBy"] = Guid.NewGuid();
        body["temporaryPassword"] = "outra-senha-9";

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var user = await response.ReadJsonAsync();
        user.GetProperty("id").GetGuid().ShouldBe(id);
        user.GetProperty("status").GetString().ShouldBe("active");
        user.GetProperty("isSystem").GetBoolean().ShouldBeFalse();
        user.GetProperty("createdBy").GetGuid().ShouldBe(before.GetProperty("createdBy").GetGuid());
        using var signIn = await client.SignInAsync($"ana.{marker}", UserTestSupport.TemporaryPassword);
        signIn.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    // #60-T06
    [Fact]
    public async Task The_person_signs_in_with_the_new_login_and_not_with_the_old_one() // USR-06, AUTH-08
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (token, id, etag) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(marker));
        var body = UserTestSupport.NewUserBody(marker);
        body["login"] = $"nova.{marker}";

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        using var withNewLogin = await client.SignInAsync($"nova.{marker}", UserTestSupport.TemporaryPassword);
        withNewLogin.StatusCode.ShouldBe(HttpStatusCode.OK);
        using var withOldLogin = await client.SignInAsync($"ana.{marker}", UserTestSupport.TemporaryPassword);
        await withOldLogin.ShouldBeProblemAsync(HttpStatusCode.Unauthorized, "invalid_credentials", "Login ou senha incorretos.");
    }

    // #60-T07
    [Fact]
    public async Task Profiles_are_replaced_and_the_ones_that_do_not_exist_are_discarded() // USR-13, CNV-12
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        var removed = await ProfileTestSupport.CreateProfileAsync(factory.Services, $"Vendas {marker}");
        var kept = await ProfileTestSupport.CreateProfileAsync(factory.Services, $"Compras {marker}");
        var added = await ProfileTestSupport.CreateProfileAsync(factory.Services, $"Estoque {marker}");
        using var client = factory.CreateHttpsClient();
        var body = UserTestSupport.NewUserBody(marker);
        body["profileIds"] = new[] { removed, kept };
        var (token, id, etag) = await RegisterAsEditorAsync(client, body);
        body["profileIds"] = new[] { kept, added, Guid.NewGuid() };

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Headers.ETag.ShouldNotBeNull().Tag.ShouldNotBe(etag);
        ProfileIdsOf(await response.ReadJsonAsync()).ShouldBe([kept, added], ignoreOrder: true);
        var (stored, _) = await ReadUserAsync(client, token, id);
        ProfileIdsOf(stored).ShouldBe([kept, added], ignoreOrder: true);
    }

    // #60-T08
    [Fact]
    public async Task The_fields_are_validated_on_a_change_too() // USR-01, USR-08, USR-11
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (token, id, etag) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(marker));
        var body = UserTestSupport.NewUserBody(marker);
        body["fullName"] = "   ";
        body["cpf"] = "111.111.111-11";
        body["address"] = new { cep = "123" };

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest, "validation_failed", ProfileTestSupport.FieldsToFix);
        problem.FieldErrors("fullName").ShouldBe(["Informe o nome completo."]);
        problem.FieldErrors("cpf").ShouldBe(["Este CPF não é válido. Confira os números ou deixe o campo em branco."]);
        problem.FieldErrors("address.cep").ShouldBe(["O CEP precisa ter 8 números."]);
    }

    // #60-T09
    [Fact]
    public async Task A_user_can_keep_the_same_login_and_display_name() // USR-03, USR-06
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (token, id, etag) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(marker));
        var body = UserTestSupport.NewUserBody(marker);
        body["phone"] = "(11) 3333-4444";

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.ReadJsonAsync()).GetProperty("phone").GetString().ShouldBe("1133334444");
    }

    // #60-T10
    [Fact]
    public async Task The_login_and_display_name_of_another_user_are_refused() // USR-03, USR-06, API-13
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        var other = await AuthTestSupport.CreateUserAsync(factory.Services, login: $"bia.{marker}", displayName: $"Bía {marker}");
        using var client = factory.CreateHttpsClient();
        var (token, id, etag) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(marker));
        var (before, _) = await ReadUserAsync(client, token, id);
        var body = UserTestSupport.NewUserBody(marker);
        body["login"] = other.Login.ToUpperInvariant();
        body["displayName"] = $"bia {marker}";

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest, "validation_failed", ProfileTestSupport.FieldsToFix);
        problem.FieldErrors("login").ShouldBe([$"Já existe um usuário com o login “bia.{marker}”. Escolha outro."]);
        problem.FieldErrors("displayName").ShouldBe(
            [$"Já existe um usuário chamado “Bía {marker}”. Use um nome diferente, por exemplo acrescentando o sobrenome ou o setor."]);
        var (after, _) = await ReadUserAsync(client, token, id);
        after.GetRawText().ShouldBe(before.GetRawText());
    }

    // #60-T11
    [Fact]
    public async Task A_deactivated_user_can_be_changed_and_stays_deactivated() // USR-40
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (token, id, _) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(marker));
        await AuthTestSupport.DeactivateUserAsync(factory.Services, id);
        var (before, etag) = await ReadUserAsync(client, token, id);
        var body = UserTestSupport.NewUserBody(marker);
        body["rg"] = "98.765.432-1";

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var user = await response.ReadJsonAsync();
        user.GetProperty("rg").GetString().ShouldBe("98.765.432-1");
        user.GetProperty("status").GetString().ShouldBe("inactive");
        user.GetProperty("deactivatedAt").GetString().ShouldBe(before.GetProperty("deactivatedAt").GetString());
        user.GetProperty("deactivatedBy").GetString().ShouldBe(before.GetProperty("deactivatedBy").GetString());
    }

    // #60-T12
    [Fact]
    public async Task Saving_with_an_old_version_is_refused_and_writes_nothing() // CNV-13, API-06
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (tokenA, id, oldVersion) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(marker));
        var (editorB, tokenB) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var bodyOfB = UserTestSupport.NewUserBody(marker);
        bodyOfB["rg"] = "Alterado por B";
        using var savedByB = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), tokenB, bodyOfB, oldVersion);
        savedByB.StatusCode.ShouldBe(HttpStatusCode.OK);
        var bodyOfA = UserTestSupport.NewUserBody(marker);
        bodyOfA["rg"] = "Alterado por A";

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), tokenA, bodyOfA, oldVersion);

        var problem = await response.ShouldBeProblemAsync(HttpStatusCode.Conflict, "concurrency_conflict", ChangedBy(editorB.DisplayName));
        problem.GetProperty("details").GetProperty("updatedByName").GetString().ShouldBe(editorB.DisplayName);
        var (stored, _) = await ReadUserAsync(client, tokenA, id);
        stored.GetRawText().ShouldBe((await savedByB.ReadJsonAsync()).GetRawText());
    }

    // #60-T13
    [Fact]
    public async Task An_old_version_is_refused_even_when_the_data_sent_equals_the_stored_data() // CNV-13
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (tokenA, id, oldVersion) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(marker));
        var (editorB, tokenB) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var bodyOfB = UserTestSupport.NewUserBody(marker);
        bodyOfB["rg"] = "Alterado por B";
        using var savedByB = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), tokenB, bodyOfB, oldVersion);
        savedByB.StatusCode.ShouldBe(HttpStatusCode.OK);

        // What B stored, sent by A with the version from before: no field changes, so only the version can refuse it.
        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), tokenA, bodyOfB, oldVersion);

        await response.ShouldBeProblemAsync(HttpStatusCode.Conflict, "concurrency_conflict", ChangedBy(editorB.DisplayName));
    }

    // #60-T14
    [Fact]
    public async Task Saving_without_if_match_is_refused_and_writes_nothing() // API-06
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (creator, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var (id, _) = await RegisterAsync(client, token, UserTestSupport.NewUserBody(marker));
        var (before, _) = await ReadUserAsync(client, token, id);
        var body = UserTestSupport.NewUserBody(marker);
        body["rg"] = "98.765.432-1";

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body);

        await response.ShouldBeProblemAsync(HttpStatusCode.Conflict, "concurrency_conflict", ChangedBy(creator.DisplayName));
        var (after, _) = await ReadUserAsync(client, token, id);
        after.GetRawText().ShouldBe(before.GetRawText());
    }

    private static string ChangedBy(string displayName) =>
        $"Este cadastro foi alterado por {displayName} enquanto você editava. Recarregue para ver a versão atual.";

    // #60-T15
    [Fact]
    public async Task The_admin_is_refused_before_the_uniqueness_check() // USR-23, USR-28
    {
        var other = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var (_, etag) = await ReadUserAsync(client, token, SystemIds.AdminUser);
        var body = UserTestSupport.NewUserBody(ProfileTestSupport.UniqueSuffix());
        body["login"] = other.Login;

        using var response = await client.SendWithTokenAsync(HttpMethod.Put, UserPath(SystemIds.AdminUser), token, body, etag);

        await response.ShouldBeProblemAsync(
            HttpStatusCode.Conflict, "system_record", "O usuário Admin é do sistema e não pode ser alterado nem desativado.");
    }

    // #60-T16
    [Fact]
    public async Task Changing_an_unknown_user_answers_not_found() // API-16
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);

        using var response = await client.SendWithTokenAsync(
            HttpMethod.Put, UserPath(Guid.NewGuid()), token, UserTestSupport.NewUserBody(ProfileTestSupport.UniqueSuffix()), "\"1\"");

        await response.ShouldBeProblemAsync(HttpStatusCode.NotFound, "not_found", "Registro não encontrado.");
    }

    // #60-T17
    [Fact]
    public async Task A_reader_on_users_cannot_change_a_user() // PERM-03, PERM-26
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Reader);
        var (_, etag) = await ReadUserAsync(client, token, user.Id);

        using var response = await client.SendWithTokenAsync(
            HttpMethod.Put, UserPath(user.Id), token, UserTestSupport.NewUserBody(ProfileTestSupport.UniqueSuffix()), etag);

        await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden, "forbidden", ProfileTestSupport.Denied);
    }

    // #60-T18
    [Fact]
    public async Task Changing_a_user_writes_no_personal_data_to_the_logs() // AUTH-20, LGPD
    {
        using var client = factory.CreateHttpsClient();
        var (token, id, etag) = await RegisterAsEditorAsync(client, UserTestSupport.NewUserBody(ProfileTestSupport.UniqueSuffix()));
        var logs = new CapturingLoggerProvider();
        using var logged = factory.WithWebHostBuilder(builder => LoggingTestSupport.CaptureEveryLevel(builder, logs));
        using var loggedClient = LoggingTestSupport.CreateHttpsClient(logged);
        var body = ChangedBody(ProfileTestSupport.UniqueSuffix());

        using var response = await loggedClient.SendWithTokenAsync(HttpMethod.Put, UserPath(id), token, body, etag);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        // Below Information is where frameworks write their diagnostics: the capture must really reach it.
        logs.Lines.ShouldContain(line => line.StartsWith($"{LogLevel.Debug} ", StringComparison.Ordinal));
        foreach (var personalValue in UserTestSupport.PersonalValuesOf(body))
        {
            logs.Lines.ShouldNotContain(line => line.Contains(personalValue, StringComparison.Ordinal), personalValue);
        }
    }

    private static string UserPath(Guid id) => $"{UserTestSupport.UsersPath}/{id}";

    /// <summary>A complete, valid body in which every field differs from `UserTestSupport.NewUserBody`.</summary>
    private static Dictionary<string, object?> ChangedBody(string marker) => new()
    {
        ["login"] = $"bia.{marker}",
        ["email"] = $"bia.{marker}@example.com",
        ["fullName"] = $"Beatriz Lima {marker}",
        ["displayName"] = $"Bia {marker}",
        ["cpf"] = "111.444.777-35",
        ["rg"] = "98.765.432-1",
        ["birthDate"] = "1985-12-03",
        ["bloodType"] = "AB-",
        ["phone"] = "(11) 3333-4444",
        ["address"] = new Dictionary<string, object?>
        {
            ["cep"] = "01310-100",
            ["street"] = "Avenida Paulista",
            ["number"] = "S/N",
            ["complement"] = "apto 101",
            ["district"] = "Bela Vista",
            ["city"] = "São Paulo",
        },
        ["emergencyContact"] = new Dictionary<string, object?>
        {
            ["name"] = "Clara Lima",
            ["relationship"] = "mãe",
            ["phone"] = "(11) 95555-6666",
        },
        ["profileIds"] = Array.Empty<Guid>(),
    };

    private static Guid[] ProfileIdsOf(JsonElement user) =>
        user.GetProperty("profileIds").EnumerateArray().Select(id => id.GetGuid()).ToArray();

    /// <summary>A new editor registers the user, and the token returned is theirs.</summary>
    private async Task<(string Token, Guid Id, string ETag)> RegisterAsEditorAsync(HttpClient client, Dictionary<string, object?> body)
    {
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var (id, etag) = await RegisterAsync(client, token, body);
        return (token, id, etag);
    }

    /// <summary>Registers a user through the API and returns the id and the `ETag`, as the screen would have them.</summary>
    private static async Task<(Guid Id, string ETag)> RegisterAsync(HttpClient client, string token, Dictionary<string, object?> body)
    {
        using var response = await client.SendWithTokenAsync(HttpMethod.Post, UserTestSupport.UsersPath, token, body);
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        return ((await response.ReadJsonAsync()).GetProperty("id").GetGuid(), response.Headers.ETag.ShouldNotBeNull().Tag);
    }

    private static async Task<(JsonElement User, string ETag)> ReadUserAsync(HttpClient client, string token, Guid id)
    {
        using var response = await client.GetWithTokenAsync(UserPath(id), token);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await response.ReadJsonAsync(), response.Headers.ETag.ShouldNotBeNull().Tag);
    }
}
