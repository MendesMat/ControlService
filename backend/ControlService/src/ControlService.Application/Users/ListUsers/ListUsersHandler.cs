using ControlService.Application.Common;
using ControlService.Application.PermissionProfiles;
using ControlService.Domain.Common;
using ControlService.Domain.PermissionProfiles;
using ControlService.Domain.Users;

namespace ControlService.Application.Users.ListUsers;

public sealed class ListUsersHandler(IUserRepository users, IPermissionProfileRepository profiles) : IQueryHandler<ListUsersQuery, ListUsersResponse>
{
    private const int DefaultPageSize = 10;
    private const int MaxPageSize = 100;

    public async Task<Result<ListUsersResponse>> Handle(ListUsersQuery query, CancellationToken cancellationToken)
    {
        if (!TryParseStatus(query.Status, out var status))
        {
            return Result<ListUsersResponse>.Failure(UserErrors.UnknownStatusFilter);
        }

        // API-17: a value out of range is brought to the nearest limit, never refused.
        var page = Math.Max(query.Page ?? 1, 1);
        var pageSize = Math.Clamp(query.PageSize ?? DefaultPageSize, 1, MaxPageSize);
        var search = query.Search ?? string.Empty;
        var filter = new UserListFilter(TextNormalization.Normalize(search), CpfDigitsIn(search), status, page, pageSize);

        var result = await users.ListAsync(filter, cancellationToken);

        // Profiles are a small list that comes whole (API-08), so a name is looked up here instead of joined in SQL.
        var profileNames = (await profiles.ListAllAsync(cancellationToken)).ToDictionary(profile => profile.Id);

        var items = result.Items
            .Select(item => new UserListItemResponse(
                item.Id, item.Login, item.DisplayName, item.FullName, item.Status == UserStatus.Active ? "active" : "inactive",
                item.IsSystem, NamesOf(item.ProfileIds, profileNames)))
            .ToArray();
        return Result<ListUsersResponse>.Success(new ListUsersResponse(items, page, pageSize, result.TotalCount));
    }

    // USR-20, USR-39: missing, null or empty means "active"; the values are compared exactly, so "Active" is unknown.
    // `status` is `null` for "all".
    private static bool TryParseStatus(string? text, out UserStatus? status)
    {
        switch (text)
        {
            case null or "" or "active":
                status = UserStatus.Active;
                return true;
            case "inactive":
                status = UserStatus.Inactive;
                return true;
            case "all":
                status = null;
                return true;
            default:
                status = null;
                return false;
        }
    }

    // USR-38: the CPF is compared only when the search, without dots, dashes and spaces, is made only of digits.
    // A search with no digits at all must not compare it: an empty text is contained in every CPF.
    private static string? CpfDigitsIn(string search)
    {
        var withoutMask = new string(search.Where(character => character is not ('.' or '-' or ' ')).ToArray());
        return withoutMask.Length > 0 && withoutMask.All(char.IsAsciiDigit) ? withoutMask : null;
    }

    // Alphabetical by the normalized name, so "álamo" comes before "Zeta" (CNV-09). A profile taken from the person and
    // deleted between the two reads is no longer in the dictionary, and is ignored (PERM-05).
    private static string[] NamesOf(IEnumerable<Guid> profileIds, Dictionary<Guid, PermissionProfile> profiles) =>
        profileIds
            .Where(profiles.ContainsKey)
            .Select(id => profiles[id])
            .OrderBy(profile => profile.NormalizedName, StringComparer.Ordinal)
            .Select(profile => profile.Name)
            .ToArray();
}
