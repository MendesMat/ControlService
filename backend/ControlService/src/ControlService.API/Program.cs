using ControlService.API.Auth;
using ControlService.API.Common;
using ControlService.API.PermissionProfiles;
using ControlService.API.Screens;
using ControlService.API.Users;
using ControlService.Application.Common;
using ControlService.Infrastructure;
using ControlService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();

// Unhandled exceptions become the generic 500 of API-12; ErrorResults.ToProblem handles Result failures.
builder.Services.AddExceptionHandler<UnexpectedErrorExceptionHandler>();
builder.Services.AddProblemDetails();

// ASP.NET Core throws for an unreadable body only in Development, which would turn the mistake of the caller into
// a 500. This way every environment only sets the status, and the empty response is filled below (API-18).
builder.Services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);

builder.Services.AddOpenApi();

// ICurrentUser and TimeProvider.System are registered here because AuditFieldsInterceptor
// (registered by AddInfrastructure) depends on both.
builder.Services.AddHttpContextAccessor();
builder.Services.AddSingleton<ICurrentUser, HttpCurrentUser>();
builder.Services.AddSingleton(TimeProvider.System);

builder.AddInfrastructure();
builder.Services.AddAuthFeature(builder.Configuration);
builder.Services.AddPermissionProfilesFeature();
builder.Services.AddUsersFeature();

var app = builder.Build();

// Since .NET 10, an exception that an IExceptionHandler handles is not logged unless this callback returns false (API-12, API-14).
app.UseExceptionHandler(new ExceptionHandlerOptions { SuppressDiagnosticsCallback = _ => false });
app.UseErrorBodyForEmptyResponses();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();

    // Migrations run automatically only here; MigrateAsync also runs the seeder.
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();
}

app.UseHttpsRedirection();

// The front-end build in wwwroot, served without signing in (decision 36). Without the folder, nothing is served.
// no-cache makes the browser check for a new version, so an old page never asks for files that no longer exist.
var frontEnd = new FileServerOptions();
frontEnd.StaticFileOptions.OnPrepareResponse = file => file.Context.Response.Headers.CacheControl = "no-cache";
app.UseFileServer(frontEnd);
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

// Every feature registers its endpoints under /api/v1.
var api = app.MapApiV1();
api.MapAuthEndpoints();
api.MapPermissionProfilesEndpoints();
api.MapUsersEndpoints();
api.MapScreensEndpoints();

app.MapDefaultEndpoints();

app.Run();
