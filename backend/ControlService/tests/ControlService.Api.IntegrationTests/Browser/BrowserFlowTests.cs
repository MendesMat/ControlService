using ControlService.Api.IntegrationTests.Auth;
using Microsoft.Playwright;
using static Microsoft.Playwright.Assertions;

namespace ControlService.Api.IntegrationTests.Browser;

/// <summary>The main flows in a real browser, with the built front-end, the API and the database. Each test
/// walks several steps on purpose: what it proves is the parts working together.</summary>
public sealed class BrowserFlowTests(BrowserFixture browser) : IClassFixture<BrowserFixture>
{
    // #187-T01
    [Fact]
    public async Task Sign_in_survives_a_reload_and_sign_out_ends_the_session()
    {
        var carla = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: "Carla Nunes");
        await using var context = await browser.NewContextAsync();
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");

        await SignInAsync(page, carla);
        await Expect(Title(page)).ToHaveTextAsync("Olá, Carla");

        await page.ReloadAsync();
        await Expect(Title(page)).ToHaveTextAsync("Olá, Carla");

        await SignOutAsync(page);
        await Expect(Title(page)).ToHaveTextAsync("Entrar");
        await Expect(page.GetByRole(AriaRole.Status)).ToHaveTextAsync("Você saiu do sistema.");

        await page.ReloadAsync();
        await Expect(Title(page)).ToHaveTextAsync("Entrar");
        await Expect(page.GetByRole(AriaRole.Status)).ToHaveCountAsync(0);
        await Expect(page.GetByRole(AriaRole.Alert)).ToHaveCountAsync(0);
    }

    private static ILocator Title(IPage page) => page.GetByRole(AriaRole.Heading, new() { Level = 1 });

    private static ILocator Button(IPage page, string name) =>
        page.GetByRole(AriaRole.Button, new() { Name = name, Exact = true });

    private static async Task SignInAsync(IPage page, TestUser user)
    {
        await page.GetByLabel("Login").FillAsync(user.Login);
        await page.GetByLabel("Senha").FillAsync(user.Password);
        await Button(page, "Entrar").ClickAsync();
    }

    private static Task SignOutAsync(IPage page) => Button(page, "Sair").ClickAsync();
}
