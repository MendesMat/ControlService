using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ControlService.Api.IntegrationTests.Auth;

/// <summary>Sets up an API whose logs a test can read (AUTH-20).</summary>
internal static class LoggingTestSupport
{
    public static void CaptureEveryLevel(IWebHostBuilder builder, CapturingLoggerProvider logs) =>
        builder.ConfigureLogging(logging =>
        {
            // A rule of this provider wins over the appsettings rules (Default: Information), which a
            // minimum level would not override.
            logging.AddFilter<CapturingLoggerProvider>(category: null, LogLevel.Trace);
            logging.Services.AddSingleton<ILoggerProvider>(logs);
        });

    public static HttpClient CreateHttpsClient(WebApplicationFactory<Program> logged) =>
        logged.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            HandleCookies = false,
        });
}
