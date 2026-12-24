using ControlService.Application.Tests.Fakes;
using ControlService.Application.Users.ListUsers;
using ControlService.Domain.PermissionProfiles;
using ControlService.Domain.Users;

namespace ControlService.Application.Tests.Users;

public class ListUsersTests
{
    // #60-T19
    // Through the endpoint it would take someone deleting the profile between the two reads of the list.
    [Fact]
    public async Task A_profile_that_no_longer_exists_is_ignored() // PERM-05
    {
        var profiles = new InMemoryPermissionProfileRepository();
        var profile = PermissionProfile.Create("Vendas", "Perfil de teste");
        profiles.Add(profile);
        var user = User.Create(
            Login.Create("ana.souza").Value, EmailAddress.Create("ana.souza@example.com").Value, "Ana Souza", "Ana Paula Souza");
        user.AssignProfiles([profile.Id, Guid.CreateVersion7()]);
        var users = new InMemoryUserRepository();
        users.Add(user);

        var result = await new ListUsersHandler(users, profiles)
            .Handle(new ListUsersQuery(Page: null, PageSize: null, Search: null, Status: null), TestContext.Current.CancellationToken);

        result.IsSuccess.ShouldBeTrue();
        result.Value.Items.ShouldHaveSingleItem().ProfileNames.ShouldBe(["Vendas"]);
    }
}
