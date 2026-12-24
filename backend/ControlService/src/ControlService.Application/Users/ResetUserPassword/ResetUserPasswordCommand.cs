namespace ControlService.Application.Users.ResetUserPassword;

/// <summary>It carries no version: the password is not part of the user record (AUTH-19).</summary>
public sealed record ResetUserPasswordCommand(Guid Id, string TemporaryPassword);
