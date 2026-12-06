using ControlService.Application.Common;
using ControlService.Application.PermissionProfiles;
using ControlService.Domain.Common;
using ControlService.Domain.PermissionProfiles;
using ControlService.Domain.Users;

namespace ControlService.Application.Users.ListUsers;

public sealed class ListUsersHandler(IUserRepository users, IPermissionProfileRepository profiles) : IQueryHandler<ListUsersQuery, ListUsersResponse>
{
    private const int DefaultPageSize = 10;

    public async Task<Result<ListUsersResponse>> Handle(ListUsersQuery query, CancellationToken cancellationToken)
    {
        var page = query.Page ?? 1;
        var pageSize = query.PageSize ?? DefaultPageSize;
        var filter = new UserListFilter(TextNormalization.Normalize(query.Search ?? string.Empty), null, null, page, pageSize);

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

    // Alphabetical by the normalized name, so "álamo" comes before "Zeta" (CNV-09).
    private static string[] NamesOf(IEnumerable<Guid> profileIds, Dictionary<Guid, PermissionProfile> profiles) =>
        profileIds
            .Select(id => profiles[id])
            .OrderBy(profile => profile.NormalizedName, StringComparer.Ordinal)
            .Select(profile => profile.Name)
            .ToArray();
}
