using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Access;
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
        var carla = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Carla"));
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

    // #187-T02
    [Fact]
    public async Task The_first_person_leaves_when_another_signs_in_on_the_same_browser()
    {
        var ana = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Ana"));
        var bruno = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Bruno"));
        await using var context = await browser.NewContextAsync();
        var first = await context.NewPageAsync();
        await first.GotoAsync("/");
        await SignInAsync(first, ana);
        await Expect(Title(first)).ToHaveTextAsync("Olá, Ana");

        var second = await context.NewPageAsync();
        await second.GotoAsync("/");
        await Expect(Title(second)).ToHaveTextAsync("Olá, Ana");
        await SignOutAsync(second);
        await SignInAsync(second, bruno);
        await Expect(Title(second)).ToHaveTextAsync("Olá, Bruno");

        await Expect(Title(first)).ToHaveTextAsync("Entrar");
        await Expect(first.GetByRole(AriaRole.Alert)).ToHaveTextAsync(
            "Outra pessoa entrou no sistema neste navegador. Entre de novo para continuar.");

        await first.ReloadAsync();
        await Expect(Title(first)).ToHaveTextAsync("Olá, Bruno");
    }

    // #187-T03
    [Fact]
    public async Task A_permission_profile_is_created_and_deleted()
    {
        var manager = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Marta"));
        await AuthTestSupport.GrantAsync(
            browser.Services, manager.Id, ScreenKeys.PermissionProfiles, AccessLevel.Manager);
        var name = $"Vendas {Guid.NewGuid():N}";
        await using var context = await browser.NewContextAsync();
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");
        await SignInAsync(page, manager);
        await OpenScreenAsync(page, "Gerenciamento", "Permissões");

        await Button(page, "Novo perfil").ClickAsync();
        await page.GetByLabel("Nome do perfil").FillAsync(name);
        await Button(page, "Salvar perfil").ClickAsync();
        await Expect(page.GetByText($"Perfil {name} salvo.")).ToBeVisibleAsync();

        await page.GetByRole(AriaRole.Link, new() { Name = name, Exact = true }).ClickAsync();
        await Button(page, "Excluir perfil").ClickAsync();
        var question = page.GetByRole(AriaRole.Dialog, new() { Name = "Excluir este perfil?" });
        await Expect(question).ToBeVisibleAsync();
        await Expect(question.GetByRole(AriaRole.Button, new() { Name = "Cancelar" })).ToBeFocusedAsync();
        await question.GetByRole(AriaRole.Button, new() { Name = "Excluir perfil" }).ClickAsync();

        await Expect(page.GetByText($"Perfil {name} excluído.")).ToBeVisibleAsync();
        await Expect(page.GetByRole(AriaRole.Table)).ToBeVisibleAsync();
        await Expect(page.GetByRole(AriaRole.Link, new() { Name = name, Exact = true })).ToHaveCountAsync(0);
        (await ProfileTestSupport.ProfileNameExistsAsync(browser.Services, name)).ShouldBeFalse();
    }

    // #187-T04
    [Fact]
    public async Task No_screen_makes_the_page_scroll_sideways_at_375_pixels()
    {
        var personName = $"{Guid.NewGuid():N}{Guid.NewGuid():N}".PadRight(81, 'x');
        var profileName = $"{Guid.NewGuid():N}{Guid.NewGuid():N}".PadRight(81, 'y');
        var person = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: personName);
        await AuthTestSupport.GrantAsync(
            browser.Services, person.Id, ScreenKeys.PermissionProfiles, AccessLevel.Manager);
        // Manager, so that the record of someone else shows its four buttons.
        await AuthTestSupport.GrantAsync(browser.Services, person.Id, ScreenKeys.Users, AccessLevel.Manager);
        var otherName = $"{Guid.NewGuid():N}{Guid.NewGuid():N}".PadRight(81, 'v');
        var other = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: otherName);
        foreach (var screen in new[] { ScreenKeys.Vehicles, ScreenKeys.Products, ScreenKeys.Warranties })
        {
            await AuthTestSupport.GrantAsync(browser.Services, person.Id, screen, AccessLevel.Reader);
        }

        await ProfileTestSupport.CreateProfileAsync(browser.Services, profileName);
        await AuthTestSupport.RequirePasswordChangeAsync(browser.Services, person.Id);
        await using var context = await browser.NewContextAsync(new() { Width = 375, Height = 812 });
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");

        await Expect(Title(page)).ToHaveTextAsync("Entrar");
        await ShouldFitTheWidthAsync(page, "Entrar");

        await SignInAsync(page, person);
        await Expect(Title(page)).ToHaveTextAsync("Crie uma senha nova");
        await ShouldFitTheWidthAsync(page, "Crie uma senha nova");

        await page.GetByLabel("Senha nova").FillAsync("outra-senha-de-teste-2");
        await page.GetByLabel("Digite a senha de novo").FillAsync("outra-senha-de-teste-2");
        await Button(page, "Salvar senha e continuar").ClickAsync();
        await Expect(Title(page)).ToHaveTextAsync($"Olá, {personName}");
        await ShouldFitTheWidthAsync(page, "tela inicial");

        await Button(page, "Menu").ClickAsync();
        await Expect(page.GetByRole(AriaRole.Navigation, new() { Name = "Menu principal" })).ToBeVisibleAsync();
        await ShouldFitTheWidthAsync(page, "menu aberto");

        await OpenScreenAsync(page, "Gerenciamento", "Veículos");
        await Expect(Title(page)).ToHaveTextAsync("Veículos");
        await ShouldFitTheWidthAsync(page, "tela em construção");

        await OpenScreenAsync(page, "Gerenciamento", "Permissões");
        var profileLink = page.GetByRole(AriaRole.Link, new() { Name = profileName, Exact = true });
        await Expect(profileLink).ToBeVisibleAsync();
        await ShouldFitTheWidthAsync(page, "lista de perfis");

        await profileLink.ClickAsync();
        await Expect(page.GetByLabel("Nome do perfil")).ToHaveValueAsync(profileName);
        await ShouldFitTheWidthAsync(page, "cadastro do perfil de nome longo");

        await Button(page, "Excluir perfil").ClickAsync();
        var question = page.GetByRole(AriaRole.Dialog, new() { Name = "Excluir este perfil?" });
        await Expect(question).ToBeInViewportAsync(new() { Ratio = 1 });
        await ShouldFitTheWidthAsync(page, "janela de exclusão");
        await question.GetByRole(AriaRole.Button, new() { Name = "Cancelar" }).ClickAsync();
        await page.GetByLabel("Descrição (opcional)").FillAsync("Alteração que não foi salva");

        await OpenScreenAsync(page, "Gerenciamento", "Usuários");
        await page.GetByLabel("Buscar por nome, login ou CPF").FillAsync(person.Login);
        await Expect(page.GetByRole(AriaRole.Status).Filter(new() { HasText = "1 usuário" })).ToBeVisibleAsync();
        await Expect(page.GetByRole(AriaRole.Table).GetByText(personName, new() { Exact = true })).ToBeVisibleAsync();
        await ShouldFitTheWidthAsync(page, "lista de usuários");

        await Button(page, "Novo usuário").ClickAsync();
        await Expect(page.GetByRole(AriaRole.Checkbox, new() { Name = profileName })).ToBeVisibleAsync();
        await ShouldFitTheWidthAsync(page, "cadastro de usuário com perfil de nome longo");
        await Button(page, "Cancelar").ClickAsync();

        await page.GetByLabel("Buscar por nome, login ou CPF").FillAsync(other.Login);
        await page.GetByRole(AriaRole.Link, new() { Name = otherName, Exact = true }).ClickAsync();
        await Expect(Button(page, "Desativar usuário")).ToBeVisibleAsync();
        await ShouldFitTheWidthAsync(page, "cadastro de usuário com as ações da conta");

        await Button(page, "Redefinir senha").ClickAsync();
        var passwordWindow = page.GetByRole(AriaRole.Dialog, new() { Name = "Redefinir senha" });
        await Expect(passwordWindow).ToBeInViewportAsync(new() { Ratio = 1 });
        await ShouldFitTheWidthAsync(page, "janela da senha com nome longo");
        await ShouldFitTheWindowAsync(passwordWindow, "janela da senha com nome longo");
        await passwordWindow.GetByRole(AriaRole.Button, new() { Name = "Cancelar" }).ClickAsync();
        await Button(page, "Cancelar").ClickAsync();

        await OpenScreenAsync(page, "Gerenciamento", "Produtos");
        await OpenScreenAsync(page, "Gerenciamento", "Garantias");
        await Expect(Title(page)).ToHaveTextAsync("Garantias");
        await Expect(page.GetByRole(AriaRole.Tab)).ToHaveCountAsync(5);
        var unsaved = page.GetByRole(AriaRole.Tab, new() { Name = "(não salvo)" });
        await Expect(unsaved).ToHaveCountAsync(1);
        await Expect(unsaved).Not.ToBeInViewportAsync();
        await ShouldFitTheWidthAsync(page, "cinco abas, uma não salva fora da parte visível");
    }

    // #189-T23
    [Fact]
    public async Task A_registered_person_signs_in_with_the_temporary_password()
    {
        var editor = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Elisa"));
        await AuthTestSupport.GrantAsync(browser.Services, editor.Id, ScreenKeys.Users, AccessLevel.Editor);
        var suffix = ProfileTestSupport.UniqueSuffix();
        var login = $"davi.{Guid.NewGuid():N}"[..30];
        const string TemporaryPassword = "senha-temporaria-1";
        await using var context = await browser.NewContextAsync();
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");
        await SignInAsync(page, editor);
        await OpenScreenAsync(page, "Gerenciamento", "Usuários");

        await Button(page, "Novo usuário").ClickAsync();
        await page.GetByLabel("Nome completo").FillAsync($"Davi {suffix}");
        await page.GetByLabel("Nome de exibição").FillAsync($"Davi {suffix}");
        await page.GetByLabel("Login", new() { Exact = true }).FillAsync(login);
        await page.GetByLabel("Senha temporária").FillAsync(TemporaryPassword);
        await Button(page, "Cadastrar usuário").ClickAsync();
        await Button(page, "Salvar sem perfil").ClickAsync();
        await Expect(page.GetByText($"Cadastro de Davi {suffix} criado.")).ToBeVisibleAsync();

        await using var otherContext = await browser.NewContextAsync();
        var other = await otherContext.NewPageAsync();
        await other.GotoAsync("/");
        await other.GetByLabel("Login", new() { Exact = true }).FillAsync(login);
        await other.GetByLabel("Senha").FillAsync(TemporaryPassword);
        await Button(other, "Entrar").ClickAsync();

        await Expect(Title(other)).ToHaveTextAsync("Crie uma senha nova");
    }

    // #197-T01
    [Fact]
    public async Task A_read_only_profile_shows_its_whole_description_at_375_pixels()
    {
        await using var context = await browser.NewContextAsync(new() { Width = 375, Height = 812 });
        var page = await OpenProfileAsReaderAsync(context, "Gerenciador");

        var description = page.GetByLabel("Descrição (opcional)");
        await Expect(description).ToBeDisabledAsync();
        await Expect(description).ToHaveValueAsync("Acesso total a todas as telas do sistema.");
        await ShouldShowItsWholeTextAsync(description);
    }

    // #197-T02
    [Fact]
    public async Task A_read_only_profile_shows_its_whole_long_name_at_375_pixels()
    {
        var profileName = $"{Guid.NewGuid():N}{Guid.NewGuid():N}".PadRight(81, 'z');
        await ProfileTestSupport.CreateProfileAsync(browser.Services, profileName);
        await using var context = await browser.NewContextAsync(new() { Width = 375, Height = 812 });
        var page = await OpenProfileAsReaderAsync(context, profileName);

        var name = page.GetByLabel("Nome do perfil");
        await Expect(name).ToBeDisabledAsync();
        await Expect(name).ToHaveValueAsync(profileName);
        await ShouldShowItsWholeTextAsync(name);
        await ShouldFitTheWidthAsync(page, "perfil só para consulta de nome longo");
    }

    // #151-T19
    [Fact]
    public async Task A_read_only_user_record_shows_a_long_display_name_at_375_pixels()
    {
        var personName = $"{Guid.NewGuid():N}{Guid.NewGuid():N}".PadRight(81, 'w');
        var person = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: personName);
        await using var context = await browser.NewContextAsync(new() { Width = 375, Height = 812 });
        var page = await OpenUserListAsReaderAsync(context, person);

        await page.GetByRole(AriaRole.Link, new() { Name = personName, Exact = true }).ClickAsync();

        var displayName = page.GetByLabel("Nome de exibição");
        await Expect(displayName).ToBeDisabledAsync();
        await Expect(displayName).ToHaveValueAsync(personName);
        await ShouldShowItsWholeTextAsync(displayName);
        await ShouldFitTheWidthAsync(page, "usuário só para consulta de nome longo");
        var bloodType = page.GetByLabel("Tipo sanguíneo (opcional)");
        await Expect(bloodType).ToBeDisabledAsync();
        await Expect(bloodType).ToHaveCSSAsync("opacity", "1");
    }

    // #151-T20
    [Fact]
    public async Task A_click_anywhere_on_the_row_opens_the_user()
    {
        var person = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Rui"));
        var profileName = $"Rotas {ProfileTestSupport.UniqueSuffix()}";
        var profileId = await ProfileTestSupport.CreateProfileAsync(browser.Services, profileName);
        await ProfileTestSupport.AssignProfileAsync(browser.Services, person.Id, profileId);
        await using var context = await browser.NewContextAsync();
        var page = await OpenUserListAsReaderAsync(context, person);

        // The link of the name lies over the cell, so the click is sent to whatever is on top of it.
        await page.GetByRole(AriaRole.Cell, new() { Name = profileName }).ClickAsync(new() { Force = true });

        await Expect(Title(page)).ToHaveTextAsync(person.DisplayName);
        await Expect(page.GetByLabel("Login", new() { Exact = true })).ToHaveValueAsync(person.Login);
    }

    // #204-T17
    [Fact]
    public async Task What_the_manager_does_to_the_account_counts_at_sign_in()
    {
        var manager = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Gina"));
        await AuthTestSupport.GrantAsync(browser.Services, manager.Id, ScreenKeys.Users, AccessLevel.Manager);
        var person = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Beto"));
        const string TemporaryPassword = "senha-temporaria-1";
        await using var context = await browser.NewContextAsync();
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");
        await SignInAsync(page, manager);
        await Expect(Title(page)).ToHaveTextAsync("Olá, Gina");
        var recordAddress = $"/#/gerenciamento/usuarios/{person.Id}";
        await page.GotoAsync(recordAddress);

        await Button(page, "Redefinir senha").ClickAsync();
        var window = page.GetByRole(AriaRole.Dialog, new() { Name = "Redefinir senha" });
        await window.GetByLabel("Senha temporária").FillAsync(TemporaryPassword);
        await window.GetByRole(AriaRole.Button, new() { Name = "Redefinir senha" }).ClickAsync();
        await Expect(page.GetByText($"Senha temporária de {person.DisplayName} definida.")).ToBeVisibleAsync();
        await ShouldLandAtAsync(person with { Password = TemporaryPassword }, "Crie uma senha nova");

        await Button(page, "Desativar usuário").ClickAsync();
        await page.GetByRole(AriaRole.Dialog, new() { Name = "Desativar este usuário?" })
            .GetByRole(AriaRole.Button, new() { Name = "Desativar usuário" })
            .ClickAsync();
        await Expect(page.GetByText($"Acesso de {person.DisplayName} desativado.")).ToBeVisibleAsync();
        await ShouldBeRefusedAsync(
            person with { Password = TemporaryPassword },
            "Este acesso está desativado. Fale com o responsável pelo sistema.");

        await page.GotoAsync(recordAddress);
        await Button(page, "Reativar usuário").ClickAsync();
        await Expect(page.GetByText($"Acesso de {person.DisplayName} reativado.")).ToBeVisibleAsync();
        await ShouldLandAtAsync(person with { Password = TemporaryPassword }, "Crie uma senha nova");
    }

    // #152-T17
    [Fact]
    public async Task The_list_returns_to_the_same_point()
    {
        var prefix = await CreatePeopleAsync();
        await using var context = await browser.NewContextAsync(new() { Width = 375, Height = 812 });
        var page = await OpenPeopleListAsync(context, prefix, AccessLevel.Editor);
        var link = page.GetByRole(AriaRole.Link, new() { Name = $"{prefix} 5", Exact = true });
        var point = await ScrollToAsync(page, link);

        await link.ClickAsync();
        await Expect(Title(page)).ToHaveTextAsync($"{prefix} 5");
        await ShouldBeScrolledToAsync(page, 0);

        await Button(page, "Voltar para Usuários").ClickAsync();
        await ShouldBeScrolledToAsync(page, point);

        await link.ClickAsync();
        await Button(page, "Cancelar").ClickAsync();
        await ShouldBeScrolledToAsync(page, point);

        // The browser keeps a scroll position of its own for each entry, which must not win.
        await link.ClickAsync();
        await Expect(Title(page)).ToHaveTextAsync($"{prefix} 5");
        await page.GoBackAsync();
        await ShouldStayScrolledToAsync(page, point);

        await link.ClickAsync();
        await Expect(page.GetByLabel("Nome completo")).ToBeVisibleAsync();
        await page.EvaluateAsync("() => window.scrollTo(0, document.documentElement.scrollHeight)");
        await page.GoBackAsync();
        await ShouldStayScrolledToAsync(page, point);

        // The message of a saved record is at the top only until the person moves on.
        await link.ClickAsync();
        await Button(page, "Salvar usuário").ClickAsync();
        var saved = page.GetByText($"Cadastro de {prefix} 5 salvo.");
        await Expect(saved).ToBeVisibleAsync();
        var row = page.GetByRole(AriaRole.Link, new() { Name = $"{prefix} 3", Exact = true });
        await ScrollToAsync(page, row);
        var height = await TopInWindowAsync(row);

        await row.ClickAsync();
        await Button(page, "Voltar para Usuários").ClickAsync();

        await Expect(saved).ToBeHiddenAsync();
        (await TopInWindowAsync(row)).ShouldBe(height, tolerance: 1);
    }

    private static Task<double> TopInWindowAsync(ILocator element) =>
        element.EvaluateAsync<double>("element => element.getBoundingClientRect().top");

    // #152-T18
    [Fact]
    public async Task Each_tab_keeps_its_own_point()
    {
        var prefix = await CreatePeopleAsync(1);
        await using var context = await browser.NewContextAsync(new() { Width = 375, Height = 812 });
        var page = await OpenPeopleListAsync(context, prefix, AccessLevel.Editor, ScreenKeys.PermissionProfiles);
        await page.GetByRole(AriaRole.Link, new() { Name = $"{prefix} 0", Exact = true }).ClickAsync();
        var link = page.GetByRole(AriaRole.Link, new() { Name = "Permissões", Exact = true });
        var point = await ScrollToAsync(page, link);
        point.ShouldBeGreaterThan(0);
        var bar = page.GetByRole(AriaRole.Tablist);
        await Expect(bar).ToBeInViewportAsync(new() { Ratio = 1 });
        (await bar.BoundingBoxAsync())!.Y.ShouldBe(0, tolerance: 1);

        await link.ClickAsync();
        await Expect(Title(page)).ToHaveTextAsync("Permissões");
        await ShouldBeScrolledToAsync(page, 0);

        await page.GetByRole(AriaRole.Tab, new() { Name = $"{prefix} 0" }).ClickAsync();
        await ShouldBeScrolledToAsync(page, point);
    }

    // #152-T19
    [Fact]
    public async Task The_field_in_error_is_not_hidden_behind_the_tab_bar()
    {
        var prefix = await CreatePeopleAsync(1);
        await using var context = await browser.NewContextAsync(new() { Width = 375, Height = 812 });
        var page = await OpenPeopleListAsync(context, prefix, AccessLevel.Editor);
        await page.GetByRole(AriaRole.Link, new() { Name = $"{prefix} 0", Exact = true }).ClickAsync();
        var fullName = page.GetByLabel("Nome completo");
        await fullName.FillAsync("");

        await Button(page, "Salvar usuário").ClickAsync();

        await Expect(fullName).ToBeFocusedAsync();
        await Expect(fullName).ToBeInViewportAsync(new() { Ratio = 1 });
        await ShouldBeBelowTheTabBarAsync(page, fullName);

        // Going back to a field that lies behind the bar brings it out, too.
        await page.GetByLabel("Nome de exibição").FocusAsync();
        await fullName.EvaluateAsync("field => window.scrollBy(0, field.getBoundingClientRect().top - 4)");
        await page.Keyboard.PressAsync("Shift+Tab");

        await Expect(fullName).ToBeFocusedAsync();
        await ShouldBeBelowTheTabBarAsync(page, fullName);
    }

    private static async Task ShouldBeBelowTheTabBarAsync(IPage page, ILocator element)
    {
        var bar = (await page.GetByRole(AriaRole.Tablist).BoundingBoxAsync())!;
        (await element.BoundingBoxAsync())!.Y.ShouldBeGreaterThanOrEqualTo(bar.Y + bar.Height);
    }

    // #152-T20
    [Fact]
    public async Task The_notice_at_the_top_is_seen_with_the_page_scrolled()
    {
        var prefix = await CreatePeopleAsync();
        await using var context = await browser.NewContextAsync(new() { Width = 375, Height = 812 });
        var page = await OpenPeopleListAsync(context, prefix, AccessLevel.Editor, ScreenKeys.Vehicles);
        await page.GetByRole(AriaRole.Link, new() { Name = $"{prefix} 5", Exact = true }).ClickAsync();

        await Button(page, "Salvar usuário").ClickAsync();

        await Expect(page.GetByText($"Cadastro de {prefix} 5 salvo.")).ToBeInViewportAsync(new() { Ratio = 1 });

        for (var tabs = 1; tabs < 15; tabs++)
        {
            await OpenScreenAsync(page, "Gerenciamento", "Veículos");
        }

        await page.GetByRole(AriaRole.Tab, new() { Name = "Usuários" }).ClickAsync();
        var link = page.GetByRole(AriaRole.Link, new() { Name = $"{prefix} 7", Exact = true });
        await ScrollToAsync(page, link);

        await link.ClickAsync(new() { Modifiers = [KeyboardModifier.Control] });

        var notice = page.GetByRole(AriaRole.Alert);
        await Expect(notice).ToContainTextAsync("Você já tem 15 abas abertas.");
        await Expect(notice).ToBeInViewportAsync(new() { Ratio = 1 });
    }

    /// <summary>People enough for a list that scrolls, who share a name nobody else has and a profile, so that
    /// saving one asks nothing.</summary>
    private async Task<string> CreatePeopleAsync(int count = 8)
    {
        var prefix = $"rol{ProfileTestSupport.UniqueSuffix()}";
        var profileId = await ProfileTestSupport.CreateProfileAsync(browser.Services, $"Perfil {prefix}");
        for (var position = 0; position < count; position++)
        {
            var person = await AuthTestSupport.CreateUserAsync(
                browser.Services, login: $"{prefix}{position}", displayName: $"{prefix} {position}");
            await ProfileTestSupport.AssignProfileAsync(browser.Services, person.Id, profileId);
        }

        return prefix;
    }

    private async Task<IPage> OpenPeopleListAsync(
        IBrowserContext context, string prefix, AccessLevel level, string? alsoReads = null)
    {
        var person = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Nina"));
        await AuthTestSupport.GrantAsync(browser.Services, person.Id, ScreenKeys.Users, level);
        if (alsoReads is not null)
        {
            await AuthTestSupport.GrantAsync(browser.Services, person.Id, alsoReads, AccessLevel.Reader);
        }

        var page = await context.NewPageAsync();
        await page.GotoAsync("/");
        await SignInAsync(page, person);
        await OpenScreenAsync(page, "Gerenciamento", "Usuários");
        await page.GetByLabel("Buscar por nome, login ou CPF").FillAsync(prefix);
        await Expect(page.GetByRole(AriaRole.Link, new() { Name = $"{prefix} 0", Exact = true })).ToBeVisibleAsync();
        // The list before the search has this person too, and measuring it would measure the wrong rows.
        await Expect(page.GetByRole(AriaRole.Link, new() { Name = person.DisplayName, Exact = true })).ToBeHiddenAsync();
        return page;
    }

    /// <summary>Scrolls until the element is in the middle of the window and returns where the page is.</summary>
    private static async Task<int> ScrollToAsync(IPage page, ILocator element)
    {
        await element.EvaluateAsync("element => element.scrollIntoView({ block: 'center' })");
        return await page.EvaluateAsync<int>("() => Math.round(window.scrollY)");
    }

    private static async Task ShouldBeScrolledToAsync(IPage page, int point) =>
        await page.WaitForFunctionAsync("point => Math.abs(window.scrollY - point) <= 1", point);

    /// <summary>The browser restores its own position a moment after the screen is back.</summary>
    private static async Task ShouldStayScrolledToAsync(IPage page, int point)
    {
        await Expect(Title(page)).ToHaveTextAsync("Usuários");
        await page.WaitForTimeoutAsync(500);
        await ShouldBeScrolledToAsync(page, point);
    }

    /// <summary>Signs in on another browser and checks the screen the person gets.</summary>
    private async Task ShouldLandAtAsync(TestUser user, string title)
    {
        await using var context = await browser.NewContextAsync();
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");
        await SignInAsync(page, user);
        await Expect(Title(page)).ToHaveTextAsync(title);
    }

    private async Task ShouldBeRefusedAsync(TestUser user, string message)
    {
        await using var context = await browser.NewContextAsync();
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");
        await SignInAsync(page, user);
        await Expect(page.GetByRole(AriaRole.Alert)).ToHaveTextAsync(message);
    }

    private async Task<IPage> OpenUserListAsReaderAsync(IBrowserContext context, TestUser person)
    {
        var reader = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Lia"));
        await AuthTestSupport.GrantAsync(browser.Services, reader.Id, ScreenKeys.Users, AccessLevel.Reader);
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");
        await SignInAsync(page, reader);
        await OpenScreenAsync(page, "Gerenciamento", "Usuários");
        await page.GetByLabel("Buscar por nome, login ou CPF").FillAsync(person.Login);
        await Expect(page.GetByRole(AriaRole.Status).Filter(new() { HasText = "1 usuário" })).ToBeVisibleAsync();
        return page;
    }

    private async Task<IPage> OpenProfileAsReaderAsync(IBrowserContext context, string profileName)
    {
        var reader = await AuthTestSupport.CreateUserAsync(browser.Services, displayName: UniqueName("Lia"));
        await AuthTestSupport.GrantAsync(
            browser.Services, reader.Id, ScreenKeys.PermissionProfiles, AccessLevel.Reader);
        var page = await context.NewPageAsync();
        await page.GotoAsync("/");
        await SignInAsync(page, reader);
        await OpenScreenAsync(page, "Gerenciamento", "Permissões");
        await page.GetByRole(AriaRole.Link, new() { Name = profileName, Exact = true }).ClickAsync();
        return page;
    }

    private static async Task ShouldShowItsWholeTextAsync(ILocator field)
    {
        var hiddenPixels = await field.EvaluateAsync<int[]>(
            "field => [field.scrollWidth - field.clientWidth, field.scrollHeight - field.clientHeight]");
        hiddenPixels[0].ShouldBeLessThanOrEqualTo(0, "Part of the text is cut off at the side of the field.");
        hiddenPixels[1].ShouldBeLessThanOrEqualTo(0, "Part of the text is cut off at the bottom of the field.");
    }

    private static async Task ShouldFitTheWidthAsync(IPage page, string step)
    {
        var excess = await page.EvaluateAsync<int>(
            "() => document.documentElement.scrollWidth - document.documentElement.clientWidth");
        excess.ShouldBeLessThanOrEqualTo(0, $"The page scrolls sideways at the step \"{step}\".");
    }

    private static async Task ShouldFitTheWindowAsync(ILocator window, string step)
    {
        var excess = await window.EvaluateAsync<int>("element => element.scrollWidth - element.clientWidth");
        excess.ShouldBeLessThanOrEqualTo(0, $"The window scrolls sideways at the step \"{step}\".");
    }

    /// <summary>The display name is unique in the database that every test shares, and the home screen greets by
    /// its first word.</summary>
    private static string UniqueName(string firstName) => $"{firstName} {ProfileTestSupport.UniqueSuffix()}";

    private static async Task OpenScreenAsync(IPage page, string area, string screen)
    {
        await Expect(Button(page, "Menu")).ToBeVisibleAsync();
        var menu = page.GetByRole(AriaRole.Navigation, new() { Name = "Menu principal" });
        if (!await menu.IsVisibleAsync())
        {
            await Button(page, "Menu").ClickAsync();
        }

        var areaButton = menu.GetByRole(AriaRole.Button, new() { Name = area });
        if (await areaButton.GetAttributeAsync("aria-expanded") != "true")
        {
            await areaButton.ClickAsync();
        }

        await menu.GetByRole(AriaRole.Button, new() { Name = screen, Exact = true }).ClickAsync();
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
