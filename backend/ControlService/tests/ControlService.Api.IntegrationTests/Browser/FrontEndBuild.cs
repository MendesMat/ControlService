using System.Diagnostics;

namespace ControlService.Api.IntegrationTests.Browser;

/// <summary>Builds the front-end with Vite for each run, so the browser tests never check an old version of a
/// screen. The type check stays with `npm run build`.</summary>
internal static class FrontEndBuild
{
    public static async Task BuildIntoAsync(string outputDirectory)
    {
        var frontEnd = FindFrontEndDirectory();
        var vite = Path.Combine(frontEnd, "node_modules", "vite", "bin", "vite.js");
        if (!File.Exists(vite))
        {
            throw new InvalidOperationException(
                $"The browser tests build the front-end, and its packages are missing. Run `npm ci` in {frontEnd}.");
        }

        var start = new ProcessStartInfo("node", [vite, "build", "--outDir", outputDirectory, "--emptyOutDir"])
        {
            WorkingDirectory = frontEnd,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        using var process = Process.Start(start)!;
        var output = process.StandardOutput.ReadToEndAsync();
        var errors = process.StandardError.ReadToEndAsync();
        await process.WaitForExitAsync();

        if (process.ExitCode != 0)
        {
            throw new InvalidOperationException($"The front-end build failed:\n{await output}\n{await errors}");
        }
    }

    private static string FindFrontEndDirectory()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var candidate = Path.Combine(directory.FullName, "frontend");
            if (File.Exists(Path.Combine(candidate, "package.json")))
            {
                return candidate;
            }
        }

        throw new InvalidOperationException($"No frontend folder above {AppContext.BaseDirectory}.");
    }
}
