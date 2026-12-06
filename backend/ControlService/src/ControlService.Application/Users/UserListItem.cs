using ControlService.Domain.Users;

namespace ControlService.Application.Users;

/// <summary>The columns the user list reads, plus the ids of the user's profiles. It is not the `User` aggregate:
/// a list reads only what it shows, so CPF, address and blood type never leave the database.</summary>
public sealed record UserListItem(
    Guid Id,
    string Login,
    string DisplayName,
    string FullName,
    UserStatus Status,
    bool IsSystem,
    IReadOnlyList<Guid> ProfileIds);

/// <summary>One page of users, in display-name order, and how many users match the whole search.</summary>
public sealed record UserPage(IReadOnlyList<UserListItem> Items, int TotalCount);

/// <summary>What the list asks of the database. `Search` is already normalized (CNV-09); `CpfDigits` is set only when
/// the search is made of digits (USR-38); `Status` is `null` for "all".</summary>
public sealed record UserListFilter(string Search, string? CpfDigits, UserStatus? Status, int Page, int PageSize);
