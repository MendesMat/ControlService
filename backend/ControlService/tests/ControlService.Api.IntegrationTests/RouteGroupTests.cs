using System.Net;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.Common;

namespace ControlService.Api.IntegrationTests;

public sealed class RouteGroupTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    // #51-T07
    [Fact]
    public async Task An_address_that_does_not_exist_is_answered_in_the_error_format() // API-12, API-16
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/v1/not-a-real-route", TestContext.Current.CancellationToken);

        await response.ShouldBeProblemAsync(HttpStatusCode.NotFound, "not_found", "Registro não encontrado.");
    }
}
