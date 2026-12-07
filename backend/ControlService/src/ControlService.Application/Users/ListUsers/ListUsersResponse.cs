namespace ControlService.Application.Users.ListUsers;

/// <summary>One page of the list (API-07). `Page` and `PageSize` are the values actually used, after being brought
/// into their limits (API-17).</summary>
public sealed record ListUsersResponse(IReadOnlyList<UserListItemResponse> Items, int Page, int PageSize, int TotalCount);

/// <summary>What the list shows of a user and nothing else: no CPF, phone, address, e-mail or other personal data.</summary>
public sealed record UserListItemResponse(
    Guid Id,
    string Login,
    string DisplayName,
    string FullName,
    string Status,
    bool IsSystem,
    IReadOnlyList<string> ProfileNames);
