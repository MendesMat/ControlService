namespace ControlService.Application.Users.CreateUser;

/// <summary>`TemporaryPassword` is never part of the record (AUTH-19).</summary>
public sealed record CreateUserCommand(UserRecordInput Record, string TemporaryPassword);
