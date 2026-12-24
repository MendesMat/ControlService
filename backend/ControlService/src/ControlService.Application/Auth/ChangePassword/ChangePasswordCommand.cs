namespace ControlService.Application.Auth.ChangePassword;

/// <summary>`UserId` and `SessionId` come from the `sub` and `sid` claims of the access token. Passwords are never trimmed:
/// a password is stored only as a hash (CNV-03 is about stored text).</summary>
public sealed record ChangePasswordCommand(Guid UserId, Guid SessionId, string Password, string PasswordConfirmation);
