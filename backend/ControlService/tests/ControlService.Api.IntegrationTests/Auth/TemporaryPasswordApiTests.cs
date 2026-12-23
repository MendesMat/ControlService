using System.Net;
using Microsoft.IdentityModel.JsonWebTokens;

namespace ControlService.Api.IntegrationTests.Auth;

/// <summary>A registered user whose temporary password must be replaced right after signing in (AUTH-14).</summary>
public sealed class TemporaryPasswordApiTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private const string NewPassword = "nova-senha-pessoa-1";

    [Fact]
    public async Task User_with_a_temporary_password_signs_in_with_must_change_password() // AUTH-14
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        using var client = factory.CreateHttpsClient();

        using var response = await client.SignInAsync(user.Login, user.Password);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await response.ReadJsonAsync();
        body.GetProperty("mustChangePassword").GetBoolean().ShouldBeTrue();
        var token = new JsonWebTokenHandler().ReadJsonWebToken(body.GetProperty("accessToken").GetString());
        token.GetClaim("must_change_password").Value.ShouldBe("true");
    }

    // #63-T06
    [Fact]
    public async Task User_with_a_temporary_password_gets_401_password_change_required_on_another_endpoint() // AUTH-14, AUTH-27
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        using var client = factory.CreateHttpsClient();
        var token = await client.SignInForTokenAsync(user);

        using var response = await client.GetWithTokenAsync(AuthApiFactory.ProtectedPath, token);

        await response.ShouldBeProblemAsync(
            HttpStatusCode.Unauthorized,
            "password_change_required",
            "Por segurança, a senha temporária precisa ser trocada antes de continuar.");
    }

    [Fact]
    public async Task User_with_a_temporary_password_can_use_me_and_sign_out()
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        using var client = factory.CreateHttpsClient();
        var token = await client.SignInForTokenAsync(user);

        using var me = await client.GetWithTokenAsync("/api/v1/me", token);
        using var signOut = await client.PostWithTokenAsync("/api/v1/auth/sign-out", token);

        me.StatusCode.ShouldBe(HttpStatusCode.OK);
        signOut.StatusCode.ShouldBe(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task Change_password_returns_new_tokens_and_unlocks_other_endpoints() // AUTH-14
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        using var client = factory.CreateHttpsClient();
        var oldToken = await client.SignInForTokenAsync(user);

        using var changed = await client.PostWithTokenAsync(
            "/api/v1/auth/change-password", oldToken, new { password = NewPassword, passwordConfirmation = NewPassword });

        changed.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await changed.ReadJsonAsync();
        body.GetProperty("mustChangePassword").GetBoolean().ShouldBeFalse();
        changed.RefreshCookie().ShouldNotBeNull();
        var newToken = body.GetProperty("accessToken").GetString();

        using var protectedCall = await client.GetWithTokenAsync(AuthApiFactory.ProtectedPath, newToken);
        protectedCall.StatusCode.ShouldBe(HttpStatusCode.OK);
        using var oldPassword = await client.SignInAsync(user.Login, user.Password);
        oldPassword.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        using var newPassword = await client.SignInAsync(user.Login, NewPassword);
        newPassword.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Change_password_ends_the_other_sessions()
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        using var client = factory.CreateHttpsClient();
        using var other = await client.SignInAsync(user.Login, user.Password);
        var otherCookie = other.RefreshCookie()!.Value.Value;
        var token = await client.SignInForTokenAsync(user);

        using var changed = await client.PostWithTokenAsync(
            "/api/v1/auth/change-password", token, new { password = NewPassword, passwordConfirmation = NewPassword });
        changed.StatusCode.ShouldBe(HttpStatusCode.OK);

        using var refreshed = await client.RefreshAsync(otherCookie);
        refreshed.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await refreshed.ReadJsonAsync()).GetProperty("code").GetString().ShouldBe("session_expired");
    }

    [Fact]
    public async Task Change_password_with_invalid_fields_returns_400_with_field_messages() // AUTH-16, API-15
    {
        var user = await CreateUserWithTemporaryPasswordAsync();
        using var client = factory.CreateHttpsClient();
        var token = await client.SignInForTokenAsync(user);

        using var response = await client.PostWithTokenAsync(
            "/api/v1/auth/change-password", token, new { password = "1234567", passwordConfirmation = "7654321" });

        var problem = await response.ShouldBeProblemAsync(
            HttpStatusCode.BadRequest, "validation_failed", "Alguns campos precisam ser corrigidos.");
        var errors = problem.GetProperty("errors");
        errors.GetProperty("password").EnumerateArray().Select(message => message.GetString())
            .ShouldBe(["A senha precisa ter pelo menos 8 caracteres."]);
        errors.GetProperty("passwordConfirmation").EnumerateArray().Select(message => message.GetString())
            .ShouldBe(["As duas senhas não são iguais. Digite de novo."]);
    }

    private async Task<TestUser> CreateUserWithTemporaryPasswordAsync()
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await AuthTestSupport.RequirePasswordChangeAsync(factory.Services, user.Id);
        return user;
    }
}
