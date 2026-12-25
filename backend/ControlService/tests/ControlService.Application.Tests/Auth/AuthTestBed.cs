using ControlService.Application.Auth;
using ControlService.Application.Auth.ChangePassword;
using ControlService.Application.Auth.CheckAccount;
using ControlService.Application.Auth.CheckScreenAccess;
using ControlService.Application.Auth.GetMe;
using ControlService.Application.Auth.RefreshSession;
using ControlService.Application.Auth.SignIn;
using ControlService.Application.Auth.SignOut;
using ControlService.Application.Common;
using ControlService.Application.Tests.Fakes;
using ControlService.Application.Users.ResetUserPassword;
using ControlService.Domain.Access;
using ControlService.Domain.PermissionProfiles;
using ControlService.Domain.Users;

namespace ControlService.Application.Tests.Auth;

/// <summary>Builds the fakes and the handlers of the authentication use cases, and the users the
/// tests sign in as, so a constructor change touches one file.</summary>
internal sealed class AuthTestBed(AuthSettings? settings = null)
{
    public AuthSettings Settings { get; } = settings ?? new AuthSettings(PasswordMinLength: 8, LockoutMinutes: 15);

    public FixedTimeProvider Clock { get; } = new(new DateTimeOffset(2026, 9, 30, 12, 0, 0, TimeSpan.Zero));

    public InMemoryUserRepository Users { get; } = new();

    public InMemoryPermissionProfileRepository Profiles { get; } = new();

    public FakeCredentialStore Credentials { get; } = new();

    public InMemorySessionStore Sessions { get; } = new();

    public FakeAccessTokenIssuer Tokens { get; } = new();

    public SignInHandler CreateSignInHandler() => new(Users, Credentials, Sessions, Tokens, Settings, Clock);

    public RefreshSessionHandler CreateRefreshSessionHandler() => new(Users, Credentials, Sessions, Tokens);

    public SignOutHandler CreateSignOutHandler() => new(Sessions);

    /// <summary>Has the password of the user reset, by the real handler, right before the next session is stored.</summary>
    public void ResetPasswordBeforeNextSession(User user, string temporaryPassword) =>
        Sessions.BeforeNextStart = () => ResetPasswordAsync(user, temporaryPassword);

    public async Task ResetPasswordAsync(User user, string temporaryPassword)
    {
        var reset = await new ResetUserPasswordHandler(Users, Credentials, Sessions)
            .Handle(new ResetUserPasswordCommand(user.Id, temporaryPassword), TestContext.Current.CancellationToken);
        reset.IsSuccess.ShouldBeTrue();
    }

    public ValidatingCommandHandler<ChangePasswordCommand, SessionGrant> CreateChangePasswordHandler() =>
        new(new ChangePasswordHandler(Users, Credentials, Sessions, Tokens), new ChangePasswordValidator(Settings));

    public GetMeHandler CreateGetMeHandler() => new(Users, Profiles);

    public CheckAccountHandler CreateCheckAccountHandler() => new(Users);

    public CheckScreenAccessHandler CreateCheckScreenAccessHandler() => new(Users, Profiles);

    /// <summary>Gives the user a new profile with the given levels.</summary>
    public PermissionProfile AddProfile(User user, params (string Screen, AccessLevel Level)[] levels)
    {
        var profile = PermissionProfile.Create($"Profile {Guid.CreateVersion7()}", "Test profile");
        foreach (var (screen, level) in levels)
        {
            profile.SetLevel(ScreenKey.Create(screen).Value, level);
        }

        Profiles.Add(profile);
        user.AssignProfiles([.. user.ProfileIds, profile.Id]);
        return profile;
    }

    public User AddActiveUser(string login, string password)
    {
        var user = User.Create(
            Login.Create(login).Value, EmailAddress.Create($"{login}@example.com").Value, login, login);
        Users.Add(user);
        Credentials.SetPassword(user.Id, password);
        return user;
    }

    /// <summary>A registered user whose temporary password must be replaced (AUTH-02, AUTH-14).</summary>
    public User AddUserWithTemporaryPassword(string login, string temporaryPassword)
    {
        var user = AddActiveUser(login, temporaryPassword);
        Credentials.RequirePasswordChange(user.Id);
        return user;
    }

    /// <summary>The Admin as the seeder creates it: the demo account, with no mandatory change (AUTH-13, AUTH-15).</summary>
    public User AddAdmin(string password)
    {
        var admin = User.CreateAdmin(EmailAddress.Create("admin@example.com").Value);
        Users.Add(admin);
        Credentials.SetPassword(admin.Id, password);
        return admin;
    }

    public User AddInactiveUser(string login, string password)
    {
        var user = AddActiveUser(login, password);
        user.Deactivate(Guid.CreateVersion7(), new DateTimeOffset(2026, 9, 2, 8, 0, 0, TimeSpan.Zero));
        return user;
    }
}
