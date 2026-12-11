using System.Net;
using Microsoft.IdentityModel.JsonWebTokens;

namespace ControlService.Api.IntegrationTests.Auth;

/// <summary>The Admin as the demo account: fixed login and password, no mandatory change (decision 21).</summary>
public sealed class AdminDemoAccountApiTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>, IAsyncLifetime
{
    // The Admin is one row in a database shared by the whole assembly: it starts and ends as seeded.
    public async ValueTask InitializeAsync() => await AuthTestSupport.ResetAdminAsync(factory.Services);

    public async ValueTask DisposeAsync() => await AuthTestSupport.ResetAdminAsync(factory.Services);

    // #63-T03
    [Fact]
    public async Task Admin_signs_in_with_the_demo_password_without_a_mandatory_change() // AUTH-13, AUTH-15
    {
        using var client = factory.CreateHttpsClient();

        using var response = await client.SignInAsync("admin", AuthTestSupport.AdminPassword);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await response.ReadJsonAsync();
        body.GetProperty("mustChangePassword").GetBoolean().ShouldBeFalse();
        var token = new JsonWebTokenHandler().ReadJsonWebToken(body.GetProperty("accessToken").GetString());
        token.TryGetClaim("must_change_password", out _).ShouldBeFalse();
    }

    // #63-T04
    [Fact]
    public async Task Admin_reaches_a_protected_route_right_after_signing_in() // AUTH-15
    {
        using var client = factory.CreateHttpsClient();
        var token = await SignInAsAdminAsync(client);

        using var response = await client.GetWithTokenAsync(AuthApiFactory.ProtectedPath, token);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    // #63-T05
    [Fact]
    public async Task Admin_cannot_change_its_password() // AUTH-15, AUTH-24
    {
        using var client = factory.CreateHttpsClient();
        var token = await SignInAsAdminAsync(client);

        using var response = await client.PostWithTokenAsync(
            "/api/v1/auth/change-password", token, new { password = "nova-senha-admin-1", passwordConfirmation = "nova-senha-admin-1" });

        await response.ShouldBeProblemAsync(
            HttpStatusCode.Forbidden, "forbidden", "Sua senha já foi criada. Para trocá-la, fale com o responsável pelo sistema.");
        using var signIn = await client.SignInAsync("admin", AuthTestSupport.AdminPassword);
        signIn.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    private static async Task<string> SignInAsAdminAsync(HttpClient client)
    {
        using var response = await client.SignInAsync("admin", AuthTestSupport.AdminPassword);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await response.ReadJsonAsync()).GetProperty("accessToken").GetString()!;
    }
}
