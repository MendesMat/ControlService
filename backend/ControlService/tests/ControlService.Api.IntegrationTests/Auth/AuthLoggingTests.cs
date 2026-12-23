using System.Net;
using ControlService.Api.IntegrationTests.Common;
using ControlService.Application.Auth;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;

namespace ControlService.Api.IntegrationTests.Auth;

public sealed class AuthLoggingTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private const string NewPassword = "nova-senha-pessoa-1";

    [Fact]
    public async Task Authentication_writes_no_password_or_token_to_the_logs() // AUTH-20, issue Definition of Done
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        await AuthTestSupport.RequirePasswordChangeAsync(factory.Services, user.Id);
        var logs = new CapturingLoggerProvider();
        using var logged = factory.WithWebHostBuilder(builder => CaptureEveryLevel(builder, logs));
        using var client = CreateHttpsClient(logged);

        using var signIn = await client.SignInAsync(user.Login, user.Password);
        signIn.StatusCode.ShouldBe(HttpStatusCode.OK);
        var signInToken = (await signIn.ReadJsonAsync()).GetProperty("accessToken").GetString()!;
        var signInCookie = signIn.RefreshCookie()!.Value.Value!;

        using var refresh = await client.RefreshAsync(signInCookie);
        refresh.StatusCode.ShouldBe(HttpStatusCode.OK);
        var refreshToken = (await refresh.ReadJsonAsync()).GetProperty("accessToken").GetString()!;
        var refreshCookie = refresh.RefreshCookie()!.Value.Value!;

        using var change = await client.PostWithTokenAsync(
            "/api/v1/auth/change-password", refreshToken, new { password = NewPassword, passwordConfirmation = NewPassword });
        change.StatusCode.ShouldBe(HttpStatusCode.OK);
        var changeToken = (await change.ReadJsonAsync()).GetProperty("accessToken").GetString()!;
        var changeCookie = change.RefreshCookie()!.Value.Value!;

        // Below Information is where frameworks write their diagnostics: the capture must really reach it.
        logs.Lines.ShouldContain(line => line.StartsWith($"{LogLevel.Debug} ", StringComparison.Ordinal));
        string[] secrets =
        [
            user.Password, NewPassword, ApiFactory.SigningKey,
            signInToken, signInCookie, refreshToken, refreshCookie, changeToken, changeCookie,
        ];
        foreach (var secret in secrets)
        {
            logs.Lines.ShouldNotContain(line => line.Contains(secret, StringComparison.Ordinal));
        }
    }

    // #99-T02
    [Fact]
    public async Task Sign_in_that_fails_unexpectedly_writes_no_password_to_the_logs() // AUTH-20
    {
        var user = await AuthTestSupport.CreateUserAsync(factory.Services);
        var logs = new CapturingLoggerProvider();
        using var logged = factory.WithWebHostBuilder(builder =>
        {
            CaptureEveryLevel(builder, logs);
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IAccessTokenIssuer>();
                services.AddSingleton<IAccessTokenIssuer, FailingAccessTokenIssuer>();
            });
        });
        using var client = CreateHttpsClient(logged);

        using var response = await client.SignInAsync(user.Login, user.Password);

        response.StatusCode.ShouldBe(HttpStatusCode.InternalServerError);
        (await response.ReadJsonAsync()).GetProperty("code").GetString().ShouldBe("unexpected_error");
        // Without these two, the test would pass when nothing at all was captured.
        logs.Lines.ShouldContain(line => line.StartsWith($"{LogLevel.Debug} ", StringComparison.Ordinal));
        logs.Lines.ShouldContain(line => line.StartsWith($"{LogLevel.Error} ", StringComparison.Ordinal)
            && line.Contains(FailingAccessTokenIssuer.Message, StringComparison.Ordinal));
        logs.Lines.ShouldNotContain(line => line.Contains(user.Password, StringComparison.Ordinal));
    }

    private static void CaptureEveryLevel(IWebHostBuilder builder, CapturingLoggerProvider logs) =>
        builder.ConfigureLogging(logging =>
        {
            // A rule of this provider wins over the appsettings rules (Default: Information), which a
            // minimum level would not override.
            logging.AddFilter<CapturingLoggerProvider>(category: null, LogLevel.Trace);
            logging.Services.AddSingleton<ILoggerProvider>(logs);
        });

    private static HttpClient CreateHttpsClient(WebApplicationFactory<Program> logged) =>
        logged.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            HandleCookies = false,
        });

    private sealed class FailingAccessTokenIssuer : IAccessTokenIssuer
    {
        public const string Message = "The token could not be signed.";

        public AccessToken Issue(Guid userId, Guid sessionId, bool mustChangePassword) =>
            throw new InvalidOperationException(Message);
    }
}
