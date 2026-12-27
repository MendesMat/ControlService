using ControlService.Application.Tests.Auth;
using ControlService.Application.Tests.Fakes;
using ControlService.Application.Users.DeactivateUser;
using ControlService.Domain.Users;

namespace ControlService.Application.Tests.Users;

public class DeactivateUserTests
{
    // #121-T03
    [Fact]
    public async Task Sessions_end_when_the_deactivation_is_cancelled_right_after_being_saved() // AUTH-21, USR-17
    {
        var bed = new AuthTestBed();
        var user = bed.AddActiveUser("bruno.lima", "senha-do-bruno");
        await bed.Sessions.StartAsync(user.Id, TestContext.Current.CancellationToken);
        using var request = new CancellationTokenSource();
        var unitOfWork = new FakeUnitOfWork { AfterSave = request.Cancel };
        var handler = new DeactivateUserHandler(bed.Users, unitOfWork, bed.Sessions, bed.Clock);

        // Nobody receives the answer of a cancelled request: what counts is what stayed stored.
        await Record.ExceptionAsync(() => handler.Handle(
            new DeactivateUserCommand(user.Id, Version: 1, By: Guid.CreateVersion7()), request.Token));

        unitOfWork.SaveCount.ShouldBe(1);
        user.Status.ShouldBe(UserStatus.Inactive);
        bed.Sessions.SessionsOf(user.Id).ShouldBeEmpty();
    }
}
