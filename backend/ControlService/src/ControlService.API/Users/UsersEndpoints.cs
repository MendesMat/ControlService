using System.Security.Claims;
using ControlService.API.Auth;
using ControlService.API.Common;
using ControlService.Application.Auth;
using ControlService.Application.Common;
using ControlService.Application.Users;
using ControlService.Application.Users.CreateUser;
using ControlService.Application.Users.DeactivateUser;
using ControlService.Application.Users.GetUser;
using ControlService.Application.Users.ListUsers;
using ControlService.Application.Users.ReactivateUser;
using ControlService.Application.Users.ResetUserPassword;
using ControlService.Application.Users.SuggestLogin;
using ControlService.Application.Users.UpdateUser;
using ControlService.Domain.Access;
using Microsoft.AspNetCore.Http.HttpResults;

namespace ControlService.API.Users;

public static class UsersEndpoints
{
    private const string UsersRoute = "/users";
    private const string UserRoute = "/users/{id:guid}";

    public static RouteGroupBuilder MapUsersEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet(UserRoute, GetUser)
            .RequireScreenAccess(ScreenKeys.Users, AccessLevel.Reader)
            .WithSummary("One user with the names of who acted; the version is in the body and in the ETag.");

        api.MapPost($"{UsersRoute}/search", ListUsers)
            .RequireScreenAccess(ScreenKeys.Users, AccessLevel.Reader)
            .WithSummary("A page of users, filtered by a search and a status; the filters travel in the body, never in the URL.");

        api.MapPost($"{UsersRoute}/login-suggestion", SuggestLogin)
            .RequireScreenAccess(ScreenKeys.Users, AccessLevel.Editor)
            .WithSummary("Suggests a login from a full name; the name travels in the body, never in the URL.");

        api.MapPost(UsersRoute, CreateUser)
            .RequireScreenAccess(ScreenKeys.Users, AccessLevel.Editor)
            .WithSummary("Registers a user with a temporary password the person must replace at the first sign-in.");

        api.MapPut(UserRoute, UpdateUser)
            .RequireScreenAccess(ScreenKeys.Users, AccessLevel.Editor)
            .WithSummary("Replaces a user's record and profiles; the version read goes in If-Match.");

        api.MapPost($"{UserRoute}/deactivate", DeactivateUser)
            .RequireScreenAccess(ScreenKeys.Users, AccessLevel.Manager)
            .WithSummary("Deactivates a user and ends their sessions; the version read goes in If-Match.");

        api.MapPost($"{UserRoute}/reactivate", ReactivateUser)
            .RequireScreenAccess(ScreenKeys.Users, AccessLevel.Manager)
            .WithSummary("Reactivates a deactivated user, who keeps the password they had; the version read goes in If-Match.");

        api.MapPost($"{UserRoute}/reset-password", ResetUserPassword)
            .RequireScreenAccess(ScreenKeys.Users, AccessLevel.Manager)
            .WithSummary("Sets a temporary password the person must replace at the next sign-in, and ends their sessions.");

        return api;
    }

    private static async Task<Results<Ok<ListUsersResponse>, ProblemHttpResult>> ListUsers(
        ListUsersRequest request,
        IQueryHandler<ListUsersQuery, ListUsersResponse> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.Handle(new ListUsersQuery(request.Page, request.PageSize, request.Search, request.Status), cancellationToken);
        return result.IsFailure ? result.Error.ToProblem() : TypedResults.Ok(result.Value);
    }

    private static async Task<Results<Ok<SuggestLoginResponse>, ProblemHttpResult>> SuggestLogin(
        SuggestLoginRequest request,
        IQueryHandler<SuggestLoginQuery, SuggestLoginResponse> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.Handle(new SuggestLoginQuery(request.FullName ?? string.Empty), cancellationToken);
        return result.IsFailure ? result.Error.ToProblem() : TypedResults.Ok(result.Value);
    }

    private static async Task<Results<Ok<UserResponse>, ProblemHttpResult>> GetUser(
        Guid id,
        IQueryHandler<GetUserQuery, UserResponse> handler,
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        var result = await handler.Handle(new GetUserQuery(id), cancellationToken);
        if (result.IsFailure)
        {
            return result.Error.ToProblem();
        }

        httpContext.Response.WriteETag(result.Value.Version);
        return TypedResults.Ok(result.Value);
    }

    private static async Task<Results<Created<UserResponse>, ProblemHttpResult>> CreateUser(
        CreateUserRequest request,
        ICommandHandler<CreateUserCommand, UserResponse> handler,
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        var result = await handler.Handle(new CreateUserCommand(request.ToInput(), request.TemporaryPassword ?? string.Empty), cancellationToken);
        if (result.IsFailure)
        {
            return result.Error.ToProblem();
        }

        httpContext.Response.WriteETag(result.Value.Version);
        return TypedResults.Created($"{ApiV1Group.Prefix}{UsersRoute}/{result.Value.Id}", result.Value);
    }

    private static async Task<Results<Ok<UserResponse>, ProblemHttpResult>> UpdateUser(
        Guid id,
        UserRecordRequest request,
        ICommandHandler<UpdateUserCommand, UserResponse> handler,
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        var result = await handler.Handle(
            new UpdateUserCommand(id, httpContext.Request.ReadIfMatch(), request.ToInput()), cancellationToken);
        if (result.IsFailure)
        {
            return result.Error.ToProblem();
        }

        httpContext.Response.WriteETag(result.Value.Version);
        return TypedResults.Ok(result.Value);
    }

    private static async Task<Results<Ok<UserResponse>, ProblemHttpResult>> DeactivateUser(
        Guid id,
        ClaimsPrincipal principal,
        ICommandHandler<DeactivateUserCommand, UserResponse> handler,
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        var userId = principal.UserId();
        if (userId is null)
        {
            return AuthErrors.SessionExpired.ToProblem();
        }

        var result = await handler.Handle(
            new DeactivateUserCommand(id, httpContext.Request.ReadIfMatch(), userId.Value), cancellationToken);
        if (result.IsFailure)
        {
            return result.Error.ToProblem();
        }

        httpContext.Response.WriteETag(result.Value.Version);
        return TypedResults.Ok(result.Value);
    }

    private static async Task<Results<Ok<UserResponse>, ProblemHttpResult>> ReactivateUser(
        Guid id,
        ICommandHandler<ReactivateUserCommand, UserResponse> handler,
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        var result = await handler.Handle(new ReactivateUserCommand(id, httpContext.Request.ReadIfMatch()), cancellationToken);
        if (result.IsFailure)
        {
            return result.Error.ToProblem();
        }

        httpContext.Response.WriteETag(result.Value.Version);
        return TypedResults.Ok(result.Value);
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> ResetUserPassword(
        Guid id,
        ResetUserPasswordRequest request,
        ICommandHandler<ResetUserPasswordCommand, Unit> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.Handle(
            new ResetUserPasswordCommand(id, request.TemporaryPassword ?? string.Empty), cancellationToken);
        return result.IsFailure ? result.Error.ToProblem() : TypedResults.NoContent();
    }

    // Every field is optional: a missing or null one means its default (API-17, USR-20).
    private sealed record ListUsersRequest(int? Page = null, int? PageSize = null, string? Search = null, string? Status = null);

    // A missing or null field is treated as empty, so it fails validation instead of crashing (API-12).
    private sealed record SuggestLoginRequest(string? FullName = null);

    private sealed record ResetUserPasswordRequest(string? TemporaryPassword = null);

    // `id`, `status`, `isSystem`, the deactivation fields and the audit fields are not read: the server decides them.
    private record UserRecordRequest
    {
        public string? Login { get; init; }

        public string? Email { get; init; }

        public string? FullName { get; init; }

        public string? DisplayName { get; init; }

        public string? Cpf { get; init; }

        public string? Rg { get; init; }

        public string? BirthDate { get; init; }

        public string? BloodType { get; init; }

        public string? Phone { get; init; }

        public AddressRequest? Address { get; init; }

        public EmergencyContactRequest? EmergencyContact { get; init; }

        public IReadOnlyList<Guid>? ProfileIds { get; init; }

        public UserRecordInput ToInput() => new(
            Login ?? string.Empty,
            Email ?? string.Empty,
            FullName ?? string.Empty,
            DisplayName ?? string.Empty,
            Cpf ?? string.Empty,
            Rg ?? string.Empty,
            BirthDate ?? string.Empty,
            BloodType ?? string.Empty,
            Phone ?? string.Empty,
            new AddressInput(
                Address?.Cep ?? string.Empty,
                Address?.Street ?? string.Empty,
                Address?.Number ?? string.Empty,
                Address?.Complement ?? string.Empty,
                Address?.District ?? string.Empty,
                Address?.City ?? string.Empty),
            new EmergencyContactInput(
                EmergencyContact?.Name ?? string.Empty,
                EmergencyContact?.Relationship ?? string.Empty,
                EmergencyContact?.Phone ?? string.Empty),
            ProfileIds ?? []);
    }

    private sealed record CreateUserRequest : UserRecordRequest
    {
        public string? TemporaryPassword { get; init; }
    }

    private sealed record AddressRequest(
        string? Cep = null, string? Street = null, string? Number = null, string? Complement = null, string? District = null, string? City = null);

    private sealed record EmergencyContactRequest(string? Name = null, string? Relationship = null, string? Phone = null);
}
