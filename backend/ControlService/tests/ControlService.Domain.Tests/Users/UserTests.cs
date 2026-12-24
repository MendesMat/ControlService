using ControlService.Domain.Common;
using ControlService.Domain.Users;

namespace ControlService.Domain.Tests.Users;

public class UserTests
{
    [Fact]
    public void Created_user_keeps_login_email_display_name_and_full_name() // USR-01, USR-02, USR-04, USR-07
    {
        var login = Login.Create("ana.souza").Value;
        var email = EmailAddress.Create("ana.souza@example.com").Value;

        var user = User.Create(login, email, "Ana Souza", "Ana Paula Souza");

        user.Login.Value.ShouldBe("ana.souza");
        user.Email.Value.ShouldBe("ana.souza@example.com");
        user.DisplayName.ShouldBe("Ana Souza");
        user.FullName.ShouldBe("Ana Paula Souza");
        user.Status.ShouldBe(UserStatus.Active);
    }

    [Fact]
    public void Created_user_stores_names_without_surrounding_spaces() // CNV-03
    {
        var login = Login.Create("ana.souza").Value;
        var email = EmailAddress.Create("ana.souza@example.com").Value;

        var user = User.Create(login, email, "  Ana Souza  ", "  Ana Paula Souza  ");

        user.DisplayName.ShouldBe("Ana Souza");
        user.FullName.ShouldBe("Ana Paula Souza");
    }

    [Fact]
    public void Normalized_display_name_ignores_case_accents_and_surrounding_spaces() // CNV-09, USR-03
    {
        var login = Login.Create("ana.souza").Value;
        var email = EmailAddress.Create("ana.souza@example.com").Value;

        var user = User.Create(login, email, " Ána SOUZA ", "Ana Paula Souza");

        user.NormalizedDisplayName.ShouldBe("ana souza");
    }

    // #11-T01
    [Fact]
    public void New_user_is_active() // AUTH-02
    {
        var user = TestData.NewUser();

        user.Status.ShouldBe(UserStatus.Active);
    }

    [Fact]
    public void New_user_gets_a_version_7_id() // CNV-04
    {
        var user = TestData.NewUser();

        user.Id.ShouldNotBe(Guid.Empty);
        var versionNibble = user.Id.ToByteArray()[7] >> 4;
        versionNibble.ShouldBe(7);
    }

    [Fact]
    public void Deactivating_an_active_user_records_status_date_and_author() // USR-16, USR-17
    {
        var user = TestData.NewUser();
        var deactivatedBy = Guid.CreateVersion7();
        var deactivatedAt = new DateTimeOffset(2026, 9, 20, 17, 41, 2, TimeSpan.Zero);

        var result = user.Deactivate(deactivatedBy, deactivatedAt);

        result.IsSuccess.ShouldBeTrue();
        user.Status.ShouldBe(UserStatus.Inactive);
        user.DeactivatedAt.ShouldBe(deactivatedAt);
        user.DeactivatedBy.ShouldBe(deactivatedBy);
    }

    [Fact]
    public void Deactivating_an_inactive_user_keeps_the_first_date_and_author() // USR-30
    {
        var user = TestData.NewUser();
        var firstBy = Guid.CreateVersion7();
        var firstAt = new DateTimeOffset(2026, 9, 20, 17, 41, 2, TimeSpan.Zero);
        user.Deactivate(firstBy, firstAt);

        var result = user.Deactivate(Guid.CreateVersion7(), new DateTimeOffset(2026, 9, 21, 9, 0, 0, TimeSpan.Zero));

        result.IsSuccess.ShouldBeTrue();
        user.DeactivatedAt.ShouldBe(firstAt);
        user.DeactivatedBy.ShouldBe(firstBy);
    }

    [Fact]
    public void Nobody_deactivates_themselves() // USR-19, USR-27
    {
        var user = TestData.NewUser();

        var result = user.Deactivate(user.Id, DateTimeOffset.UtcNow);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("self_deactivation");
        result.Error.Message.ShouldBe("Você não pode desativar o seu próprio acesso.");
        user.Status.ShouldBe(UserStatus.Active);
    }

    [Fact]
    public void Reactivating_an_inactive_user_makes_it_active() // USR-18
    {
        var user = TestData.NewUser();
        user.Deactivate(Guid.CreateVersion7(), new DateTimeOffset(2026, 9, 20, 17, 41, 2, TimeSpan.Zero));

        var result = user.Reactivate();

        result.IsSuccess.ShouldBeTrue();
        user.Status.ShouldBe(UserStatus.Active);
    }

    [Fact]
    public void Reactivated_user_has_no_deactivation_date_or_author() // users.md data model
    {
        var user = TestData.NewUser();
        user.Deactivate(Guid.CreateVersion7(), new DateTimeOffset(2026, 9, 20, 17, 41, 2, TimeSpan.Zero));

        user.Reactivate();

        user.DeactivatedAt.ShouldBeNull();
        user.DeactivatedBy.ShouldBeNull();
    }

    [Fact]
    public void Reactivating_a_user_who_is_not_inactive_is_refused() // USR-18, USR-29
    {
        var user = TestData.NewUser();

        var result = user.Reactivate();

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("not_inactive");
        result.Error.Message.ShouldBe("Só é possível reativar um acesso desativado.");
    }

    [Fact]
    public void User_may_have_no_profiles() // USR-21, USR-13
    {
        var user = TestData.NewUser();

        user.ProfileIds.ShouldBeEmpty();
    }

    [Fact]
    public void Assigning_profiles_replaces_them_and_ignores_repeated_ids()
    {
        var user = TestData.NewUser();
        var first = Guid.CreateVersion7();
        var second = Guid.CreateVersion7();
        user.AssignProfiles([first]);

        var result = user.AssignProfiles([second, second]);

        result.IsSuccess.ShouldBeTrue();
        user.ProfileIds.ShouldBe([second]);
    }

    [Fact]
    public void Admin_has_the_fixed_system_values_and_the_configured_email() // USR-23, USR-24
    {
        var email = EmailAddress.Create("admin@example.com").Value;

        var admin = User.CreateAdmin(email);

        admin.Id.ShouldBe(SystemIds.AdminUser);
        admin.Login.Value.ShouldBe("admin");
        admin.DisplayName.ShouldBe("Admin");
        admin.FullName.ShouldBe("Administrador do sistema");
        admin.Email.ShouldBe(email);
        admin.Status.ShouldBe(UserStatus.Active);
        admin.IsSystem.ShouldBeTrue();
        admin.ProfileIds.ShouldBe([SystemIds.ManagerProfile]);
    }

    [Fact]
    public void Admin_cannot_be_deactivated() // USR-19, USR-23, USR-28
    {
        var admin = TestData.NewAdmin();

        var result = admin.Deactivate(Guid.CreateVersion7(), DateTimeOffset.UtcNow);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("system_record");
        result.Error.Message.ShouldBe("O usuário Admin é do sistema e não pode ser alterado nem desativado.");
        admin.Status.ShouldBe(UserStatus.Active);
    }

    [Fact]
    public void Admin_profiles_cannot_change() // USR-24, USR-28
    {
        var admin = TestData.NewAdmin();

        var result = admin.AssignProfiles([Guid.CreateVersion7()]);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("system_record");
        result.Error.Message.ShouldBe("O usuário Admin é do sistema e não pode ser alterado nem desativado.");
        admin.ProfileIds.ShouldBe([SystemIds.ManagerProfile]);
    }

    // #60-T01
    [Fact]
    public void Changing_the_record_replaces_its_data_and_the_normalized_names() // CNV-03, CNV-09
    {
        var user = TestData.NewUser();
        var personalData = PersonalData.Create(
            Cpf.Create("52998224725").Value, "12.345.678-9", new DateOnly(1990, 4, 17), null, null, Address.Empty, EmergencyContact.Empty);

        var result = user.ChangeRecord(
            Login.Create("ana.lima").Value, EmailAddress.Create("ana.lima@example.com").Value, " Ána LIMA ", "  Ána LIMA  ", personalData);

        result.IsSuccess.ShouldBeTrue();
        user.Login.Value.ShouldBe("ana.lima");
        user.Email.Value.ShouldBe("ana.lima@example.com");
        user.DisplayName.ShouldBe("Ána LIMA");
        user.NormalizedDisplayName.ShouldBe("ana lima");
        user.FullName.ShouldBe("Ána LIMA");
        user.NormalizedFullName.ShouldBe("ana lima");
        user.PersonalData.ShouldBe(personalData);
    }

    // #60-T02
    [Fact]
    public void Admin_record_cannot_change() // USR-23, USR-28
    {
        var admin = TestData.NewAdmin();

        var result = admin.ChangeRecord(
            Login.Create("ana.lima").Value, EmailAddress.Create("ana.lima@example.com").Value, "Ana Lima", "Ana Paula Lima",
            PersonalData.Create(null, "12.345.678-9", null, null, null, Address.Empty, EmergencyContact.Empty));

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("system_record");
        result.Error.Message.ShouldBe("O usuário Admin é do sistema e não pode ser alterado nem desativado.");
        admin.Login.Value.ShouldBe("admin");
        admin.Email.Value.ShouldBe("admin@example.com");
        admin.DisplayName.ShouldBe("Admin");
        admin.NormalizedDisplayName.ShouldBe("admin");
        admin.FullName.ShouldBe("Administrador do sistema");
        admin.NormalizedFullName.ShouldBe("administrador do sistema");
        admin.PersonalData.ShouldBe(PersonalData.Empty);
    }
}
