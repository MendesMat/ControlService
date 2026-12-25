using System.Diagnostics.CodeAnalysis;
using ControlService.Domain.Common;

namespace ControlService.Domain.Users;

public sealed class User : AuditedAggregate
{
    private readonly List<ProfileAssignment> _profileAssignments = [];

    private User(
        Guid id, bool isSystem, UserStatus status, Login login, EmailAddress email, string displayName, string fullName)
    {
        Id = id;
        IsSystem = isSystem;
        Status = status;
        SetAccessAndNames(login, email, displayName, fullName);
    }

    public Guid Id { get; }

    public bool IsSystem { get; }

    public Login Login { get; private set; }

    public EmailAddress Email { get; private set; }

    public string DisplayName { get; private set; }

    public string NormalizedDisplayName { get; private set; }

    public string FullName { get; private set; }

    /// <summary>The full name without accents, in lowercase, for the list's search (CNV-09).</summary>
    public string NormalizedFullName { get; private set; }

    // Not a constructor parameter: EF Core cannot bind a complex property to one.
    public PersonalData PersonalData { get; private set; } = PersonalData.Empty;

    public IReadOnlyCollection<Guid> ProfileIds => _profileAssignments.Select(assignment => assignment.ProfileId).ToArray();

    public UserStatus Status { get; private set; }

    public DateTimeOffset? DeactivatedAt { get; private set; }

    public Guid? DeactivatedBy { get; private set; }

    public static User Create(
        Login login, EmailAddress email, string displayName, string fullName, PersonalData? personalData = null) =>
        new(Guid.CreateVersion7(), isSystem: false, UserStatus.Active, login, email, displayName, fullName)
        {
            PersonalData = personalData ?? PersonalData.Empty,
        };

    public static User CreateAdmin(EmailAddress email)
    {
        var login = Login.Create("admin").Value;
        var admin = new User(SystemIds.AdminUser, isSystem: true, UserStatus.Active, login, email, "Admin", "Administrador do sistema");
        admin.ReplaceProfiles([SystemIds.ManagerProfile]);
        return admin;
    }

    /// <summary>Replaces what the registration form holds, except the profiles. A deactivated user can be changed too,
    /// and stays deactivated (USR-40).</summary>
    public Result ChangeRecord(
        Login login, EmailAddress email, string displayName, string fullName, PersonalData personalData)
    {
        var systemCheck = EnsureNotSystem();
        if (systemCheck.IsFailure)
        {
            return systemCheck;
        }

        SetAccessAndNames(login, email, displayName, fullName);
        PersonalData = personalData;
        return Result.Success();
    }

    public Result Deactivate(Guid by, DateTimeOffset now)
    {
        var systemCheck = EnsureNotSystem();
        if (systemCheck.IsFailure)
        {
            return systemCheck;
        }

        if (by == Id)
        {
            return Result.Failure(new Error(
                "self_deactivation",
                "Você não pode desativar o seu próprio acesso."));
        }

        if (Status == UserStatus.Inactive)
        {
            return Result.Success();
        }

        Status = UserStatus.Inactive;
        DeactivatedAt = now;
        DeactivatedBy = by;
        return Result.Success();
    }

    public Result AssignProfiles(IEnumerable<Guid> profileIds)
    {
        var systemCheck = EnsureNotSystem();
        if (systemCheck.IsFailure)
        {
            return systemCheck;
        }

        ReplaceProfiles(profileIds);
        return Result.Success();
    }

    public Result Reactivate()
    {
        if (Status != UserStatus.Inactive)
        {
            return Result.Failure(new Error(
                "not_inactive",
                "Só é possível reativar um acesso desativado."));
        }

        Status = UserStatus.Active;
        DeactivatedAt = null;
        DeactivatedBy = null;
        return Result.Success();
    }

    /// <summary>Refuses the Admin (USR-28). Public because the password is outside this aggregate (AUTH-19), and
    /// resetting it is refused for the Admin too (AUTH-15).</summary>
    public Result EnsureNotSystem() => IsSystem
        ? Result.Failure(new Error(
            "system_record",
            "O usuário Admin é do sistema e não pode ser alterado nem desativado."))
        : Result.Success();

    [MemberNotNull(
        nameof(Login), nameof(Email), nameof(DisplayName), nameof(NormalizedDisplayName), nameof(FullName), nameof(NormalizedFullName))]
    private void SetAccessAndNames(Login login, EmailAddress email, string displayName, string fullName)
    {
        Login = login;
        Email = email;
        DisplayName = displayName.Trim();
        NormalizedDisplayName = TextNormalization.Normalize(DisplayName);
        FullName = fullName.Trim();
        NormalizedFullName = TextNormalization.Normalize(FullName);
    }

    private void ReplaceProfiles(IEnumerable<Guid> profileIds)
    {
        _profileAssignments.Clear();
        _profileAssignments.AddRange(profileIds.Distinct().Select(id => new ProfileAssignment(id)));
    }
}
