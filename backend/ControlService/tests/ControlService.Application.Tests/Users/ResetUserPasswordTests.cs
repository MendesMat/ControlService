using ControlService.Application.Auth;
using ControlService.Application.Auth.SignIn;
using ControlService.Application.Tests.Auth;
using ControlService.Application.Users.ResetUserPassword;
using ControlService.Domain.Common;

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

    // #123-T06
    [Fact]
    public async Task Session_opened_before_the_password_is_saved_ends_even_when_the_reset_is_cancelled() // AUTH-29
    {
        var bed = new AuthTestBed();
        var user = bed.AddActiveUser("bruno.lima", "senha-do-bruno");
        Result<SessionGrant>? signIn = null;
        bed.Credentials.BeforeNextReset = async () => signIn = await bed.CreateSignInHandler().Handle(
            new SignInCommand("bruno.lima", "senha-do-bruno"), TestContext.Current.CancellationToken);
        using var request = new CancellationTokenSource();
        bed.Credentials.AfterSave = request.Cancel;
        var handler = new ResetUserPasswordHandler(bed.Users, bed.Credentials, bed.Sessions);

        // Nobody receives the answer of a cancelled request: what counts is what stayed stored.
        await Record.ExceptionAsync(() => handler.Handle(new ResetUserPasswordCommand(user.Id, "senha-temporaria"), request.Token));

        signIn.ShouldNotBeNull();
        signIn.IsSuccess.ShouldBeTrue();
        bed.Sessions.SessionsOf(user.Id).ShouldBeEmpty();
        (await bed.Credentials.IsCurrentPasswordAsync(user.Id, "senha-temporaria", TestContext.Current.CancellationToken))
            .ShouldBeTrue();
    }
}
