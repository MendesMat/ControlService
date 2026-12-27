using ControlService.Application.Tests.Auth;
using ControlService.Application.Users.ResetUserPassword;

namespace ControlService.Application.Tests.Users;

public class ResetUserPasswordTests
{
    // #121-T01
    [Fact]
    public async Task Sessions_end_when_the_reset_is_cancelled_right_after_saving_the_password() // AUTH-29
    {
        var bed = new AuthTestBed();
        var user = bed.AddActiveUser("bruno.lima", "senha-do-bruno");
        await bed.Sessions.StartAsync(user.Id, TestContext.Current.CancellationToken);
        using var request = new CancellationTokenSource();
        bed.Credentials.AfterSave = request.Cancel;
        var handler = new ResetUserPasswordHandler(bed.Users, bed.Credentials, bed.Sessions);

        // Nobody receives the answer of a cancelled request: what counts is what stayed stored.
        await Record.ExceptionAsync(() => handler.Handle(new ResetUserPasswordCommand(user.Id, "senha-temporaria"), request.Token));

        (await bed.Credentials.IsCurrentPasswordAsync(user.Id, "senha-temporaria", TestContext.Current.CancellationToken))
            .ShouldBeTrue();
        (await bed.Credentials.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeTrue();
        bed.Sessions.SessionsOf(user.Id).ShouldBeEmpty();
    }
}
