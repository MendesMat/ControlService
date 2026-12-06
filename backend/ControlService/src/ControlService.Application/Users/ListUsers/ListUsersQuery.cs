namespace ControlService.Application.Users.ListUsers;

/// <summary>The filters travel in the body of a POST because the search may hold part of a CPF, and personal data
/// never goes in the URL (API-04). A missing or null field means "the default" (API-17, USR-20).</summary>
public sealed record ListUsersQuery(int? Page, int? PageSize, string? Search, string? Status);
