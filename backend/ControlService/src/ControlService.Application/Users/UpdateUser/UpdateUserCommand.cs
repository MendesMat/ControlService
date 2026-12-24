namespace ControlService.Application.Users.UpdateUser;

/// <summary>`Version` is what the screen read, from `If-Match`. `Record` replaces the whole record: a field left out
/// becomes empty.</summary>
public sealed record UpdateUserCommand(Guid Id, uint Version, UserRecordInput Record);
