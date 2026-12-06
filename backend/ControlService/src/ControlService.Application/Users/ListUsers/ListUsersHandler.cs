using ControlService.Application.Common;
using ControlService.Domain.Common;
using ControlService.Domain.Users;

namespace ControlService.Application.Users.ListUsers;

public sealed class ListUsersHandler(IUserRepository users) : IQueryHandler<ListUsersQuery, ListUsersResponse>
{
    private const int DefaultPageSize = 10;

    public async Task<Result<ListUsersResponse>> Handle(ListUsersQuery query, CancellationToken cancellationToken)
    {
        var page = query.Page ?? 1;
        var pageSize = query.PageSize ?? DefaultPageSize;
        var filter = new UserListFilter(TextNormalization.Normalize(query.Search ?? string.Empty), null, null, page, pageSize);

        var result = await users.ListAsync(filter, cancellationToken);

        var items = result.Items
            .Select(item => new UserListItemResponse(
                item.Id, item.Login, item.DisplayName, item.FullName, item.Status == UserStatus.Active ? "active" : "inactive",
                item.IsSystem, []))
            .ToArray();
        return Result<ListUsersResponse>.Success(new ListUsersResponse(items, page, pageSize, result.TotalCount));
    }
}
