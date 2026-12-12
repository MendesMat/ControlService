using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Api.IntegrationTests.Users;
using ControlService.Domain.Access;

namespace ControlService.Api.IntegrationTests;

// A request the API cannot read is the caller's mistake: it gets an answer in the documented error format,
// never the generic 500 nor an empty response.
public sealed class UnreadableRequestApiTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private const string SignInPath = "/api/v1/auth/sign-in";
    private const string UnreadableBody = "Não foi possível ler os dados enviados. Atualize a página e tente de novo.";
    private const string SessionEnded = "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.";
    private const string MalformedJson = """{"name":""";

    // #51-T01
    [Fact]
    public async Task A_body_with_a_field_of_the_wrong_type_is_refused() // API-18
    {
        using var client = factory.CreateHttpsClient();
        using var content = new StringContent("""{"login": 5}""", Encoding.UTF8, "application/json");

        using var response = await client.PostAsync(SignInPath, content, TestContext.Current.CancellationToken);

        await ShouldBeUnreadableBodyAsync(response);
    }

    // #51-T02
    [Fact]
    public async Task A_malformed_json_body_is_refused() // API-18
    {
        using var client = factory.CreateHttpsClient();
        using var content = new StringContent("""{"login":""", Encoding.UTF8, "application/json");

        using var response = await client.PostAsync(SignInPath, content, TestContext.Current.CancellationToken);

        await ShouldBeUnreadableBodyAsync(response);
    }

    // #51-T03
    [Fact]
    public async Task A_body_that_is_not_json_is_refused() // API-18
    {
        using var client = factory.CreateHttpsClient();
        using var content = new StringContent("login=ana.souza", Encoding.UTF8, "text/plain");

        using var response = await client.PostAsync(SignInPath, content, TestContext.Current.CancellationToken);

        await ShouldBeUnreadableBodyAsync(response);
    }

    // #51-T04
    [Theory]
    [InlineData(null)]
    [InlineData("null")]
    public async Task A_request_without_a_body_is_refused(string? json) // API-18
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(
            factory, client, ScreenKeys.PermissionProfiles, AccessLevel.Editor);
        object? body = json is null ? null : JsonElement.Parse(json);

        using var response = await client.SendWithTokenAsync(HttpMethod.Post, ProfileTestSupport.ProfilesPath, token, body);

        await ShouldBeUnreadableBodyAsync(response);
    }

    // #51-T05
    [Fact]
    public async Task A_user_with_a_malformed_profile_id_is_refused_and_not_created() // API-18, USR-13
    {
        var marker = ProfileTestSupport.UniqueSuffix();
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, ScreenKeys.Users, AccessLevel.Editor);
        var body = UserTestSupport.NewUserBody(marker);
        body["profileIds"] = new[] { "abc" };

        using var response = await client.SendWithTokenAsync(HttpMethod.Post, UserTestSupport.UsersPath, token, body);

        await ShouldBeUnreadableBodyAsync(response);
        (await UserTestSupport.LoginExistsAsync(factory.Services, $"ana.{marker}")).ShouldBeFalse();
    }

    // #51-T06
    [Theory]
    [InlineData(ScreenKeys.PermissionProfiles, $"{ProfileTestSupport.ProfilesPath}/abc")]
    [InlineData(ScreenKeys.Users, $"{UserTestSupport.UsersPath}/abc")]
    public async Task An_id_that_is_not_a_guid_is_answered_as_a_missing_record(string screen, string path) // API-16
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(factory, client, screen, AccessLevel.Reader);

        using var response = await client.GetWithTokenAsync(path, token);

        await response.ShouldBeProblemAsync(HttpStatusCode.NotFound, "not_found", "Registro não encontrado.");
    }

    // #51-T08
    [Fact]
    public async Task The_session_is_required_before_the_body_is_read() // API-18
    {
        using var client = factory.CreateHttpsClient();
        using var content = new StringContent(MalformedJson, Encoding.UTF8, "application/json");

        using var response = await client.PostAsync(
            ProfileTestSupport.ProfilesPath, content, TestContext.Current.CancellationToken);

        await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized, "session_expired", SessionEnded);
    }

    // #51-T09
    [Fact]
    public async Task An_unreadable_body_is_refused_before_the_level_is_checked() // API-18
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(
            factory, client, ScreenKeys.PermissionProfiles, AccessLevel.Reader);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var content = new StringContent(MalformedJson, Encoding.UTF8, "application/json");

        using var response = await client.PostAsync(
            ProfileTestSupport.ProfilesPath, content, TestContext.Current.CancellationToken);

        await ShouldBeUnreadableBodyAsync(response);
    }

    // #51-T10
    [Theory]
    [InlineData(null)]
    [InlineData("null")]
    public async Task The_level_is_checked_first_when_the_body_is_missing(string? json) // API-18
    {
        using var client = factory.CreateHttpsClient();
        var (_, token) = await ProfileTestSupport.SignInWithLevelAsync(
            factory, client, ScreenKeys.PermissionProfiles, AccessLevel.Reader);
        object? body = json is null ? null : JsonElement.Parse(json);

        using var response = await client.SendWithTokenAsync(HttpMethod.Post, ProfileTestSupport.ProfilesPath, token, body);

        await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden, "forbidden", ProfileTestSupport.Denied);
    }

    private static async Task ShouldBeUnreadableBodyAsync(HttpResponseMessage response)
    {
        JsonElement problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest, "invalid_request", UnreadableBody);
        problem.GetProperty("traceId").GetString().ShouldNotBeNullOrEmpty();
        problem.TryGetProperty("errors", out _).ShouldBeFalse();
    }
}
