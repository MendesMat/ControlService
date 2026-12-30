using Microsoft.AspNetCore.Hosting;

namespace ControlService.Api.IntegrationTests.Common;

/// <summary>The real API with a front-end to serve. The web root is a temporary folder with made-up files, so the
/// tests of how the API serves files do not depend on a front-end build. The browser tests (Browser/) build it.</summary>
public sealed class FrontEndFactory(PostgresContainerFixture postgres) : ApiFactory(postgres)
{
    public const string IndexHtml = "<!doctype html><title>Test front-end</title>";
    public const string Script = "console.log('test front-end');";

    private readonly DirectoryInfo _webRoot = CreateWebRoot();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseWebRoot(_webRoot.FullName);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && Directory.Exists(_webRoot.FullName))
        {
            _webRoot.Delete(recursive: true);
        }
    }

    private static DirectoryInfo CreateWebRoot()
    {
        var webRoot = Directory.CreateTempSubdirectory("controlservice-wwwroot-");
        File.WriteAllText(Path.Combine(webRoot.FullName, "index.html"), IndexHtml);
        var assets = webRoot.CreateSubdirectory("assets");
        File.WriteAllText(Path.Combine(assets.FullName, "app.js"), Script);
        return webRoot;
    }
}
