namespace ControlService.Application.Users.DeactivateUser;

/// <summary>`Version` is what the screen read, from `If-Match`. `By` is the signed-in person, who cannot be the
/// user deactivated (USR-19).</summary>
public sealed record DeactivateUserCommand(Guid Id, uint Version, Guid By);
