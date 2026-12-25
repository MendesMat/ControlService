using System.Globalization;
using System.Net;
using System.Text.Json;
using ControlService.Api.IntegrationTests.Auth;
using ControlService.Api.IntegrationTests.PermissionProfiles;
using ControlService.Domain.Common;
using ControlService.Domain.Users;
using ControlService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ControlService.Api.IntegrationTests.Users;

/// <summary>What the users endpoint tests repeat.</summary>
internal static class UserTestSupport
{
    public const string UsersPath = "/api/v1/users";

    public const string SuggestionPath = "/api/v1/users/login-suggestion";

    public const string SearchPath = "/api/v1/users/search";

    public const string TemporaryPassword = "temporaria-1";

    public static string UserPath(Guid id) => $"{UsersPath}/{id}";

    /// <summary>The message of `concurrency_conflict` (CNV-13).</summary>
    public static string ChangedBy(string displayName) =>
        $"Este cadastro foi alterado por {displayName} enquanto você editava. Recarregue para ver a versão atual.";

    /// <summary>Reads the user through the API and returns the record and the `ETag`, as the screen would have them.</summary>
    public static async Task<(JsonElement User, string ETag)> ReadUserAsync(HttpClient client, string token, Guid id)
    {
        using var response = await client.GetWithTokenAsync(UserPath(id), token);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await response.ReadJsonAsync(), response.Headers.ETag.ShouldNotBeNull().Tag);
    }

    public static async Task ShouldHaveStatusAsync(HttpClient client, string token, Guid id, string status)
    {
        var (user, _) = await ReadUserAsync(client, token, id);
        user.GetProperty("status").GetString().ShouldBe(status);
    }

    public static Task<HttpResponseMessage> DeactivateAsync(HttpClient client, string token, Guid id, string? ifMatch = null) =>
        client.SendWithTokenAsync(HttpMethod.Post, $"{UserPath(id)}/deactivate", token, ifMatch: ifMatch);

    /// <summary>Signs in and returns the value of the refresh cookie, which is what identifies the session.</summary>
    public static async Task<string> StartSessionAsync(HttpClient client, TestUser user)
    {
        using var response = await client.SignInAsync(user.Login, user.Password);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return response.RefreshCookie().ShouldNotBeNull().Value.ToString();
    }

    /// <summary>Values of `NewUserBody` that a log line may contain by chance: "10" is part of many timestamps.</summary>
    private static readonly string[] CommonValues = ["10"];

    /// <summary>Fields accepted with a mask and stored as digits (CNV-07).</summary>
    private static readonly string[] MaskedFields = ["cpf", "phone", "cep"];

    /// <summary>Fields also stored without accents and in lowercase, to be compared and searched (CNV-09, USR-38).</summary>
    private static readonly string[] NormalizedFields = ["fullName", "displayName"];

    /// <summary>A complete, valid request body with fictitious data. `marker` makes the login and the names
    /// unique, since the database is shared by the whole assembly. Tests change it with indexers.</summary>
    public static Dictionary<string, object?> NewUserBody(string marker) => new()
    {
        ["login"] = $"ana.{marker}",
        ["email"] = $"ana.{marker}@example.com",
        ["fullName"] = $"Ana Paula Souza {marker}",
        ["displayName"] = $"Ana {marker}",
        ["cpf"] = "529.982.247-25",
        ["rg"] = "12.345.678-9",
        ["birthDate"] = "1990-04-17",
        ["bloodType"] = "O+",
        ["phone"] = "(21) 98765-4321",
        ["address"] = new Dictionary<string, object?>
        {
            ["cep"] = "20040-020",
            ["street"] = "Rua da Assembleia",
            ["number"] = "10",
            ["complement"] = "sala 501",
            ["district"] = "Centro",
            ["city"] = "Rio de Janeiro",
        },
        ["emergencyContact"] = new Dictionary<string, object?>
        {
            ["name"] = "Marcos Souza",
            ["relationship"] = "irmão",
            ["phone"] = "(21) 99876-5432",
        },
        ["profileIds"] = Array.Empty<Guid>(),
        ["temporaryPassword"] = TemporaryPassword,
    };

    /// <summary>The values of a request body that no log may contain (AUTH-20, LGPD), as sent and as stored. They are
    /// read from the body itself, so a field added to `NewUserBody` is included without being listed here.</summary>
    public static IEnumerable<string> PersonalValuesOf(Dictionary<string, object?> body) =>
        body.SelectMany(field => PersonalValuesOf(field.Key, field.Value));

    private static IEnumerable<string> PersonalValuesOf(string field, object? value) => value switch
    {
        null or "" or Guid[] => [], // Every line "contains" an empty text.
        Dictionary<string, object?> group => PersonalValuesOf(group),
        string text when CommonValues.Contains(text) => [],
        string text when MaskedFields.Contains(field) => [text, string.Concat(text.Where(char.IsAsciiDigit))],
        string text when NormalizedFields.Contains(field) => [text, TextNormalization.Normalize(text)],
        string text when field == "birthDate" => [text, AsLogged(DateOnly.Parse(text, CultureInfo.InvariantCulture))],
        string text => [text],
        _ => throw new NotSupportedException($"Decide how the value of '{field}' would appear in a log."),
    };

    /// <summary>The birth date is stored as a date, and a logger writes a date as "04/17/1990".</summary>
    private static string AsLogged(DateOnly date) => date.ToString(CultureInfo.InvariantCulture);

    /// <summary>Writes an active user straight to the database, for the list tests, which need names and a CPF
    /// that the shared helper does not set. The login is the marker plus a short suffix, so it is unique.</summary>
    public static async Task<User> CreateListedUserAsync(
        IServiceProvider services, string displayName, string fullName, string? login = null, string? cpf = null)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var suffix = Guid.NewGuid().ToString("N")[..12];
        login ??= $"u{suffix}";
        var personalData = cpf is null
            ? null
            : PersonalData.Create(
                Cpf.Create(cpf).Value, string.Empty, null, null, null, Address.Empty, EmergencyContact.Empty);
        var user = User.Create(
            Login.Create(login).Value, EmailAddress.Create($"{login}@example.com").Value, displayName, fullName, personalData);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    /// <summary>Reads the user straight from the database, outside the API.</summary>
    public static async Task<User> FindUserAsync(IServiceProvider services, Guid id)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Users.AsNoTracking().SingleAsync(user => user.Id == id);
    }

    public static async Task<bool> LoginExistsAsync(IServiceProvider services, string login)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var candidate = Login.Create(login).Value;
        return await db.Users.AnyAsync(user => user.Login == candidate);
    }
}
