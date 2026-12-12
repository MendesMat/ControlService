using ControlService.Application.Common;
using ControlService.Domain.Common;

namespace ControlService.API.Common;

/// <summary>ASP.NET Core refuses some requests before any endpoint runs and answers them with a status and no
/// body. This fills those empty responses in the documented error format (API-12), so the screens always get a
/// `code` and a message. A response that already has a body, or another status, stays as it is.</summary>
internal static class EmptyErrorResponses
{
    private static readonly Error InvalidRequest = new(
        "invalid_request",
        "Não foi possível ler os dados enviados. Atualize a página e tente de novo.");

    public static IApplicationBuilder UseErrorBodyForEmptyResponses(this IApplicationBuilder app) =>
        app.UseStatusCodePages(async context =>
        {
            var httpContext = context.HttpContext;
            if (ErrorFor(httpContext.Response.StatusCode) is { } error)
            {
                await error.ToProblem().ExecuteAsync(httpContext);
            }
        });

    private static Error? ErrorFor(int status) => status switch
    {
        StatusCodes.Status400BadRequest or StatusCodes.Status415UnsupportedMediaType => InvalidRequest, // API-18
        StatusCodes.Status404NotFound => CommonErrors.NotFound, // API-16
        _ => null,
    };
}
