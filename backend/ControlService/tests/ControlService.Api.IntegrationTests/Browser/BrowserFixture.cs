using ControlService.Api.IntegrationTests.Common;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Playwright;

namespace ControlService.Api.IntegrationTests.Browser;

/// <summary>What the browser tests share: the front-end built into a temporary folder, the API listening on a
/// real address with it, and the Google Chrome installed on the machine, without a window.</summary>
public sealed class BrowserFixture(PostgresContainerFixture postgres) : IAsyncLifetime
{
    private readonly DirectoryInfo _webRoot = Directory.CreateTempSubdirectory("controlservice-browser-");
    private BuiltFrontEndFactory? _api;
    private IPlaywright? _playwright;
    private IBrowser? _browser;

    public IServiceProvider Services => _api!.Services;

    public async ValueTask InitializeAsync()
    {
        await FrontEndBuild.BuildIntoAsync(_webRoot.FullName);

        // The real clock, unlike AuthApiFactory: the browser would discard a cookie that looks expired.
        _api = new BuiltFrontEndFactory(postgres, _webRoot.FullName);
        _api.UseKestrel(0);
        _api.StartServer();

        _playwright = await Playwright.CreateAsync();
        _browser = await LaunchChromeAsync(_playwright);
        Assertions.SetDefaultExpectTimeout(10_000);
    }

    /// <summary>A browser nobody has used: no cookie and no preference of another test.</summary>
    public Task<IBrowserContext> NewContextAsync(ViewportSize? viewport = null)
    {
        var options = new BrowserNewContextOptions { BaseURL = _api!.ClientOptions.BaseAddress.ToString() };
        if (viewport is not null)
        {
            options.ViewportSize = viewport;
        }

        return _browser!.NewContextAsync(options);
    }

    public async ValueTask DisposeAsync()
    {
        if (_browser is not null)
        {
            await _browser.DisposeAsync();
        }

        _playwright?.Dispose();

        if (_api is not null)
        {
            await _api.DisposeAsync();
        }

        _webRoot.Delete(recursive: true);
    }

    private static async Task<IBrowser> LaunchChromeAsync(IPlaywright playwright)
    {
        try
        {
            return await playwright.Chromium.LaunchAsync(new() { Channel = "chrome" });
        }
        catch (PlaywrightException error)
        {
            throw new InvalidOperationException(
                "The browser tests need Google Chrome installed. If it is, Playwright may be older than it.", error);
        }
    }

    private sealed class BuiltFrontEndFactory(PostgresContainerFixture postgres, string webRoot) : ApiFactory(postgres)
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseWebRoot(webRoot);
        }
    }
}
