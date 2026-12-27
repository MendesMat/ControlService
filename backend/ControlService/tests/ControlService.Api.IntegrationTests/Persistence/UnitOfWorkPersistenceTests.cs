using ControlService.Application.Common;
using ControlService.Domain.Common;
using ControlService.Domain.PermissionProfiles;
using ControlService.Domain.Users;
using ControlService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace ControlService.Api.IntegrationTests.Persistence;

public sealed class UnitOfWorkPersistenceTests(PersistenceApiFactory factory) : IClassFixture<PersistenceApiFactory>
{
    [Fact]
    public async Task Unit_of_work_saves_the_changes()
    {
        var profile = PermissionProfile.Create("Perfil UoW", "Criado via IUnitOfWork");

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        db.PermissionProfiles.Add(profile);

        var result = await unitOfWork.SaveChangesAsync(TestContext.Current.CancellationToken);

        result.IsSuccess.ShouldBeTrue();
        await using var verifyScope = factory.Services.CreateAsyncScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await verifyDb.PermissionProfiles.AnyAsync(p => p.Id == profile.Id, TestContext.Current.CancellationToken)).ShouldBeTrue();
    }

    [Fact]
    public async Task Version_changes_on_every_save() // CNV-12
    {
        var user = User.Create(
            Login.Create("elder.teixeira").Value, EmailAddress.Create("elder.teixeira@example.com").Value,
            "Elder Teixeira", "Elder Teixeira");

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Users.Add(user);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        var firstVersion = user.Version;

        user.Deactivate(SystemIds.AdminUser, DateTimeOffset.UtcNow);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);

        user.Version.ShouldNotBe(firstVersion);
    }

    // #130-T01
    [Fact]
    public async Task Creating_a_user_with_a_login_just_saved_is_refused() // USR-06, API-13
    {
        await SaveNewAsync(NewUser("karla.dias", "Karla Dias"));
        var second = NewUser("karla.dias", "Karla Duarte");

        var result = await SaveThroughUnitOfWorkAsync(db => db.Users.Add(second));

        ShouldRefuseFields(result, ("login", "Já existe um usuário com o login “karla.dias”. Escolha outro."));
        (await ExistsAsync<User>(second.Id)).ShouldBeFalse();
    }

    // #130-T02
    [Fact]
    public async Task Creating_a_user_with_a_display_name_just_saved_is_refused() // USR-03, CNV-09
    {
        await SaveNewAsync(NewUser("lucia.prado", "Lúcia Prado"));
        var second = NewUser("lucia.paes", "LUCIA PRADO");

        var result = await SaveThroughUnitOfWorkAsync(db => db.Users.Add(second));

        ShouldRefuseFields(result, ("displayName",
            "Já existe um usuário chamado “Lúcia Prado”. Use um nome diferente, por exemplo acrescentando o sobrenome ou o setor."));
        (await ExistsAsync<User>(second.Id)).ShouldBeFalse();
    }

    // #130-T03
    [Fact]
    public async Task Both_fields_are_refused_when_login_and_display_name_were_just_saved() // USR-03, USR-06
    {
        await SaveNewAsync(NewUser("marcos.leal", "Marcos Leal"), NewUser("marcos.vidal", "Marcos Vidal"));
        var second = NewUser("marcos.leal", "Marcos Vidal");

        var result = await SaveThroughUnitOfWorkAsync(db => db.Users.Add(second));

        ShouldRefuseFields(result,
            ("login", "Já existe um usuário com o login “marcos.leal”. Escolha outro."),
            ("displayName",
                "Já existe um usuário chamado “Marcos Vidal”. Use um nome diferente, por exemplo acrescentando o sobrenome ou o setor."));
        (await ExistsAsync<User>(second.Id)).ShouldBeFalse();
    }

    // #130-T04
    [Fact]
    public async Task Changing_a_user_to_a_login_just_saved_is_refused_without_naming_the_persons_own_name() // USR-06, API-13
    {
        var nina = NewUser("nina.rocha", "Nina Rocha");
        await SaveNewAsync(NewUser("otavio.luz", "Otávio Luz"), nina);

        var result = await SaveThroughUnitOfWorkAsync(db =>
        {
            var read = db.Users.Single(user => user.Id == nina.Id);
            read.ChangeRecord(Login.Create("otavio.luz").Value, read.Email, read.DisplayName, read.FullName, read.PersonalData);
        });

        ShouldRefuseFields(result, ("login", "Já existe um usuário com o login “otavio.luz”. Escolha outro."));
        await using var scope = factory.Services.CreateAsyncScope();
        var verifyDb = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var stored = await verifyDb.Users.SingleAsync(user => user.Id == nina.Id, TestContext.Current.CancellationToken);
        stored.Login.Value.ShouldBe("nina.rocha");
    }

    // #130-T05
    [Fact]
    public async Task Creating_a_profile_with_a_name_just_saved_is_refused() // PERM-17, CNV-09
    {
        await SaveNewAsync(PermissionProfile.Create("Manutenção", string.Empty));
        var second = PermissionProfile.Create("MANUTENCAO", string.Empty);

        var result = await SaveThroughUnitOfWorkAsync(db => db.PermissionProfiles.Add(second));

        ShouldRefuseFields(result, ("name", "Já existe um perfil chamado Manutenção. Escolha outro nome."));
        (await ExistsAsync<PermissionProfile>(second.Id)).ShouldBeFalse();
    }

    // #130-T06
    [Fact]
    public async Task Renaming_a_profile_to_a_name_just_saved_is_refused() // PERM-17, API-13
    {
        var profile = PermissionProfile.Create("Recepção", string.Empty);
        await SaveNewAsync(PermissionProfile.Create("Faturamento", string.Empty), profile);

        var result = await SaveThroughUnitOfWorkAsync(db =>
            db.PermissionProfiles.Single(stored => stored.Id == profile.Id).ChangeDetails("Faturamento", string.Empty));

        ShouldRefuseFields(result, ("name", "Já existe um perfil chamado Faturamento. Escolha outro nome."));
        await using var scope = factory.Services.CreateAsyncScope();
        var verifyDb = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var saved = await verifyDb.PermissionProfiles.SingleAsync(stored => stored.Id == profile.Id, TestContext.Current.CancellationToken);
        saved.Name.ShouldBe("Recepção");
    }

    // #129-T01
    [Fact]
    public async Task Deleting_a_profile_just_assigned_is_refused_naming_who_has_it() // PERM-20, CNV-09
    {
        var profile = PermissionProfile.Create("Perfil recém-atribuído", string.Empty);
        await SaveNewAsync(profile);
        var breno = NewUser("breno.castro", "Breno Castro");
        var alvaro = NewUser("alvaro.pinto", "Álvaro Pinto");
        breno.AssignProfiles([profile.Id]);
        alvaro.AssignProfiles([profile.Id]);
        await SaveNewAsync(breno, alvaro);

        var result = await SaveThroughUnitOfWorkAsync(db =>
            db.PermissionProfiles.Remove(db.PermissionProfiles.Single(stored => stored.Id == profile.Id)));

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("profile_in_use");
        result.Error.Message.ShouldBe(
            "Álvaro Pinto, Breno Castro usa(m) este perfil. Tire o perfil dessa(s) pessoa(s) na tela Usuários e depois volte para excluir.");
        var details = result.Error.Details.ShouldNotBeNull();
        details["userNames"].ShouldBeAssignableTo<IReadOnlyList<string>>().ShouldBe(["Álvaro Pinto", "Breno Castro"]);
        (await ExistsAsync<PermissionProfile>(profile.Id)).ShouldBeTrue();
    }

    // #129-T02
    [Fact]
    public async Task Creating_a_user_drops_a_profile_just_deleted() // USR-13
    {
        var kept = PermissionProfile.Create("Perfil que fica no cadastro", string.Empty);
        await SaveNewAsync(kept);
        var deletedProfileId = Guid.CreateVersion7();
        var user = NewUser("paula.nunes", "Paula Nunes");
        user.AssignProfiles([kept.Id, deletedProfileId]);

        var result = await SaveThroughUnitOfWorkAsync(db => db.Users.Add(user));

        result.IsSuccess.ShouldBeTrue();
        user.ProfileIds.ShouldBe([kept.Id]);
        (await StoredUserAsync(user.Id)).ProfileIds.ShouldBe([kept.Id]);
    }

    // #129-T03
    [Fact]
    public async Task Changing_a_user_drops_a_profile_just_deleted() // USR-13
    {
        var current = PermissionProfile.Create("Perfil que a pessoa já tem", string.Empty);
        var added = PermissionProfile.Create("Perfil novo na alteração", string.Empty);
        await SaveNewAsync(current, added);
        var rafael = NewUser("rafael.moura", "Rafael Moura");
        rafael.AssignProfiles([current.Id]);
        await SaveNewAsync(rafael);
        var deletedProfileId = Guid.CreateVersion7();

        var result = await SaveThroughUnitOfWorkAsync(db =>
        {
            var read = db.Users.Single(user => user.Id == rafael.Id);
            read.ChangeRecord(read.Login, read.Email, read.DisplayName, "Rafael Moura Lima", read.PersonalData);
            read.AssignProfiles([current.Id, added.Id, deletedProfileId]);
        });

        result.IsSuccess.ShouldBeTrue();
        var stored = await StoredUserAsync(rafael.Id);
        stored.FullName.ShouldBe("Rafael Moura Lima");
        stored.ProfileIds.ShouldBe([current.Id, added.Id], ignoreOrder: true);
    }

    // #129-T04
    [Fact]
    public async Task A_foreign_key_refusal_that_is_not_about_a_deleted_profile_stays_unexpected() // API-14
    {
        var profile = PermissionProfile.Create("Perfil que continua existindo", string.Empty);
        await SaveNewAsync(profile);
        var user = NewUser("sonia.braga", "Sônia Braga");
        user.AssignProfiles([profile.Id]);
        // The author does not exist, so another foreign key refuses the save.
        factory.CurrentUser.UserId = Guid.CreateVersion7();

        try
        {
            var exception = await Should.ThrowAsync<DbUpdateException>(() => SaveThroughUnitOfWorkAsync(db => db.Users.Add(user)));

            exception.InnerException.ShouldBeOfType<PostgresException>().SqlState.ShouldBe("23503");
            (await ExistsAsync<User>(user.Id)).ShouldBeFalse();
        }
        finally
        {
            factory.CurrentUser.UserId = SystemIds.AdminUser;
        }
    }

    private static User NewUser(string login, string displayName) => User.Create(
        Login.Create(login).Value, EmailAddress.Create($"{login}@example.com").Value, displayName, displayName);

    private async Task SaveNewAsync(params AuditedAggregate[] records)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.AddRange(records);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    // Saves without the handler's duplicate check, which is what happens when two saves cross.
    private async Task<Result> SaveThroughUnitOfWorkAsync(Action<AppDbContext> change)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        change(scope.ServiceProvider.GetRequiredService<AppDbContext>());
        return await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    private async Task<User> StoredUserAsync(Guid id)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Users.SingleAsync(user => user.Id == id, TestContext.Current.CancellationToken);
    }

    private async Task<bool> ExistsAsync<TAggregate>(Guid id)
        where TAggregate : AuditedAggregate
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.FindAsync<TAggregate>([id], TestContext.Current.CancellationToken) is not null;
    }

    private static void ShouldRefuseFields(Result result, params (string Field, string Message)[] expected)
    {
        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("validation_failed");
        result.Error.Message.ShouldBe("Alguns campos precisam ser corrigidos.");
        var fields = result.Error.Fields.ShouldNotBeNull();
        fields.Keys.ShouldBe(expected.Select(entry => entry.Field), ignoreOrder: true);
        foreach (var (field, message) in expected)
        {
            fields[field].ShouldBe([message]);
        }
    }
}
