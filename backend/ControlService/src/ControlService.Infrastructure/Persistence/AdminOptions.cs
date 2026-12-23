namespace ControlService.Infrastructure.Persistence;

/// <summary>The Admin's e-mail comes from configuration, read only when the Admin record is missing
/// (USR-24, USR-33). Its password is the fixed one of the demo account, not configuration
/// (AUTH-13, decision 21): see SystemRecordsSeeder.AdminPassword.</summary>
public sealed class AdminOptions
{
    public const string SectionName = "Admin";

    public required string Email { get; init; }
}
