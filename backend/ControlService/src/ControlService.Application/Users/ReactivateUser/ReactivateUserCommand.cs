namespace ControlService.Application.Users.ReactivateUser;

/// <summary>`Version` is what the screen read, from `If-Match`.</summary>
public sealed record ReactivateUserCommand(Guid Id, uint Version);
