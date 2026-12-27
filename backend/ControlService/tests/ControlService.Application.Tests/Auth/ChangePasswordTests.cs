using ControlService.Application.Auth;
using ControlService.Application.Auth.ChangePassword;
using ControlService.Application.Auth.SignIn;
using ControlService.Application.Tests.Fakes;
using ControlService.Domain.Common;

namespace ControlService.Application.Tests.Auth;

public class ChangePasswordTests
{
    [Fact]
    public async Task Short_password_is_refused() // AUTH-16, API-15
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");

        var result = await ChangePasswordAsync(bed, user.Id, "1234567", "1234567");

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("validation_failed");
        result.Error.Message.ShouldBe("Alguns campos precisam ser corrigidos.");
        result.Error.Fields.ShouldNotBeNull();
        result.Error.Fields["password"].ShouldBe(["A senha precisa ter pelo menos 8 caracteres."]);
    }

    [Fact]
    public async Task Password_of_exactly_the_minimum_length_is_accepted() // AUTH-16
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");

        var result = await ChangePasswordAsync(bed, user.Id, "12345678", "12345678");

        result.IsSuccess.ShouldBeTrue();
    }

    [Fact]
    public async Task Different_confirmation_is_refused() // AUTH-16
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");

        var result = await ChangePasswordAsync(bed, user.Id, "12345678", "87654321");

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("validation_failed");
        result.Error.Fields.ShouldNotBeNull();
        result.Error.Fields["passwordConfirmation"].ShouldBe(["As duas senhas não são iguais. Digite de novo."]);
    }

    [Fact]
    public async Task Minimum_length_message_uses_the_configured_length() // AUTH-28
    {
        var bed = new AuthTestBed(new AuthSettings(PasswordMinLength: 10, LockoutMinutes: 15));
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");

        var result = await ChangePasswordAsync(bed, user.Id, "123456789", "123456789");

        result.IsFailure.ShouldBeTrue();
        result.Error.Fields.ShouldNotBeNull();
        result.Error.Fields["password"].ShouldBe(["A senha precisa ter pelo menos 10 caracteres."]);
    }

    // #63-T07
    [Fact]
    public async Task Password_equal_to_the_temporary_one_is_refused() // AUTH-25
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");

        var result = await ChangePasswordAsync(bed, user.Id, "senha-temporaria", "senha-temporaria");

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("validation_failed");
        result.Error.Message.ShouldBe("Alguns campos precisam ser corrigidos.");
        result.Error.Fields.ShouldNotBeNull();
        result.Error.Fields["password"].ShouldBe(["A nova senha precisa ser diferente da senha temporária."]);
        bed.Sessions.SessionsOf(user.Id).ShouldHaveSingleItem(); // Only the one that asked: none was started.
    }

    [Fact]
    public async Task Account_without_a_mandatory_change_cannot_use_change_password() // AUTH-24
    {
        var bed = new AuthTestBed();
        var user = bed.AddActiveUser("ana.souza", "senha-da-ana");

        var result = await ChangePasswordAsync(bed, user.Id, "nova-senha-1", "nova-senha-1");

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("forbidden");
        result.Error.Message.ShouldBe("Sua senha já foi criada. Para trocá-la, fale com o responsável pelo sistema.");
        bed.Sessions.SessionsOf(user.Id).ShouldHaveSingleItem(); // Only the one that asked: none was started.
    }

    [Fact]
    public async Task Changing_the_password_ends_every_session_and_starts_a_new_one()
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");
        var other = bed.AddActiveUser("ana.souza", "senha-da-ana");
        var signIn = bed.CreateSignInHandler();
        await signIn.Handle(new SignInCommand("bruno.lima", "senha-temporaria"), TestContext.Current.CancellationToken);
        await signIn.Handle(new SignInCommand("bruno.lima", "senha-temporaria"), TestContext.Current.CancellationToken);
        await signIn.Handle(new SignInCommand("ana.souza", "senha-da-ana"), TestContext.Current.CancellationToken);

        var result = await ChangePasswordAsync(bed, user.Id, "nova-senha-1", "nova-senha-1");

        result.IsSuccess.ShouldBeTrue();
        var session = bed.Sessions.SessionsOf(user.Id).ShouldHaveSingleItem();
        result.Value.RefreshToken.ShouldBe(session.RefreshToken);
        result.Value.AccessToken.ShouldBe(FakeAccessTokenIssuer.TokenFor(user.Id, session.Id, mustChangePassword: false));
        result.Value.MustChangePassword.ShouldBeFalse();
        (await bed.Credentials.IsCurrentPasswordAsync(user.Id, "nova-senha-1", TestContext.Current.CancellationToken)).ShouldBeTrue();
        (await bed.Credentials.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeFalse();
        bed.Sessions.SessionsOf(other.Id).ShouldHaveSingleItem();
    }

    [Fact]
    public async Task Change_password_of_a_user_that_no_longer_exists_is_refused_as_session_expired() // AUTH-17
    {
        var bed = new AuthTestBed();

        var result = await ChangePasswordAsync(bed, Guid.CreateVersion7(), "nova-senha-1", "nova-senha-1");

        result.IsFailure.ShouldBeTrue();
        result.Error.ShouldBe(AuthErrors.SessionExpired);
    }

    // #120-T03
    [Fact]
    public async Task Change_password_is_refused_when_the_password_is_reset_before_the_new_session_is_created() // AUTH-29, AUTH-35
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");
        var session = await bed.Sessions.StartAsync(user.Id, TestContext.Current.CancellationToken);
        bed.ResetPasswordBeforeNextSession(user, "outra-temporaria");

        var result = await bed.CreateChangePasswordHandler().Handle(
            new ChangePasswordCommand(user.Id, session.SessionId, "nova-senha-1", "nova-senha-1"),
            TestContext.Current.CancellationToken);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("session_expired");
        result.Error.Message.ShouldBe("Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.");
        bed.Sessions.SessionsOf(user.Id).ShouldBeEmpty();
        (await bed.Credentials.IsCurrentPasswordAsync(user.Id, "outra-temporaria", TestContext.Current.CancellationToken))
            .ShouldBeTrue();
        (await bed.Credentials.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeTrue();
    }

    // #121-T02
    [Fact]
    public async Task Previous_sessions_end_when_the_change_is_cancelled_right_after_saving_the_password() // changePassword
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");
        var session = await bed.Sessions.StartAsync(user.Id, TestContext.Current.CancellationToken);
        var other = await bed.Sessions.StartAsync(user.Id, TestContext.Current.CancellationToken);
        using var request = new CancellationTokenSource();
        bed.Credentials.AfterSave = request.Cancel;

        // Nobody receives the answer of a cancelled request: what counts is what stayed stored.
        await Record.ExceptionAsync(() => bed.CreateChangePasswordHandler().Handle(
            new ChangePasswordCommand(user.Id, session.SessionId, "nova-senha-1", "nova-senha-1"), request.Token));

        (await bed.Credentials.IsCurrentPasswordAsync(user.Id, "nova-senha-1", TestContext.Current.CancellationToken))
            .ShouldBeTrue();
        (await bed.Credentials.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeFalse();
        (await bed.Sessions.ExistsAsync(session.SessionId, TestContext.Current.CancellationToken)).ShouldBeFalse();
        (await bed.Sessions.ExistsAsync(other.SessionId, TestContext.Current.CancellationToken)).ShouldBeFalse();
    }

    // #123-T01
    [Fact]
    public async Task Change_password_is_refused_when_the_password_is_reset_right_after_the_session_is_checked() // AUTH-35
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");
        var session = await bed.Sessions.StartAsync(user.Id, TestContext.Current.CancellationToken);
        bed.Sessions.AfterNextExistsCheck = () => bed.ResetPasswordAsync(user, "outra-temporaria");

        var result = await bed.CreateChangePasswordHandler().Handle(
            new ChangePasswordCommand(user.Id, session.SessionId, "nova-senha-1", "nova-senha-1"),
            TestContext.Current.CancellationToken);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("session_expired");
        result.Error.Message.ShouldBe("Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.");
        (await bed.Credentials.IsCurrentPasswordAsync(user.Id, "outra-temporaria", TestContext.Current.CancellationToken))
            .ShouldBeTrue();
        (await bed.Credentials.MustChangePasswordAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeTrue();
        bed.Sessions.SessionsOf(user.Id).ShouldBeEmpty();
    }

    // #123-T02
    [Fact]
    public async Task Change_password_from_an_old_session_is_refused_while_the_reset_is_finishing() // AUTH-29, AUTH-34
    {
        var bed = new AuthTestBed();
        var user = bed.AddUserWithTemporaryPassword("bruno.lima", "senha-temporaria");
        var session = await bed.Sessions.StartAsync(user.Id, TestContext.Current.CancellationToken);
        Result<SessionGrant>? change = null;
        bed.Credentials.AfterNextReset = async () => change = await bed.CreateChangePasswordHandler().Handle(
            new ChangePasswordCommand(user.Id, session.SessionId, "nova-senha-1", "nova-senha-1"),
            TestContext.Current.CancellationToken);

        await bed.ResetPasswordAsync(user, "outra-temporaria");

        change.ShouldNotBeNull();
        change.IsFailure.ShouldBeTrue();
        change.Error.Code.ShouldBe("session_expired");
        change.Error.Message.ShouldBe("Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.");
        (await bed.Credentials.IsCurrentPasswordAsync(user.Id, "outra-temporaria", TestContext.Current.CancellationToken))
            .ShouldBeTrue();
        bed.Sessions.SessionsOf(user.Id).ShouldBeEmpty();
    }

    /// <summary>Asks for the change from a session of the user, as the endpoint does (AUTH-34).</summary>
    private static async Task<Result<SessionGrant>> ChangePasswordAsync(
        AuthTestBed bed, Guid userId, string password, string passwordConfirmation)
    {
        var session = await bed.Sessions.StartAsync(userId, TestContext.Current.CancellationToken);
        return await bed.CreateChangePasswordHandler().Handle(
            new ChangePasswordCommand(userId, session.SessionId, password, passwordConfirmation), TestContext.Current.CancellationToken);
    }
}
