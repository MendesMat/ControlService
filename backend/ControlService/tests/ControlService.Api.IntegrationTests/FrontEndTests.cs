using System.Net;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.Common;

namespace ControlService.Api.IntegrationTests;

public sealed class FrontEndTests(FrontEndFactory factory) : IClassFixture<FrontEndFactory>
{
    // #142-T01
    [Fact]
    public async Task The_start_page_is_served_at_the_root_without_signing_in() // decision 36
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/", TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Content.Headers.ContentType?.MediaType.ShouldBe("text/html");
        (await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken))
            .ShouldBe(FrontEndFactory.IndexHtml);
    }

    // #142-T02
    [Fact]
    public async Task The_files_the_page_uses_are_served() // decision 36
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/assets/app.js", TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Content.Headers.ContentType?.MediaType.ShouldBe("text/javascript");
        (await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken))
            .ShouldBe(FrontEndFactory.Script);
    }

    // #142-T03
    [Fact]
    public async Task The_browser_is_asked_to_check_whether_the_page_changed() // decision 36
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/", TestContext.Current.CancellationToken);

        response.Headers.CacheControl.ShouldNotBeNull().NoCache.ShouldBeTrue();
    }

    // #142-T04
    [Theory]
    [InlineData("/api/v1/not-a-real-route")]
    [InlineData("/not-a-real-page")]
    public async Task An_unknown_address_is_not_answered_with_the_start_page(string address) // API-12, API-16
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(address, TestContext.Current.CancellationToken);

        await response.ShouldBeProblemAsync(HttpStatusCode.NotFound, "not_found", "Registro não encontrado.");
    }
}
