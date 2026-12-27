using ControlService.Application.Common;
using ControlService.Domain.Access;
using ControlService.Domain.Common;
using ControlService.Domain.PermissionProfiles;
using ControlService.Domain.Users;
using ControlService.Infrastructure.Auth;
using ControlService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace ControlService.Api.IntegrationTests.Persistence;

public sealed class ConcurrencyPersistenceTests(PersistenceApiFactory factory) : IClassFixture<PersistenceApiFactory>
{
    [Fact]
    public async Task Saving_over_a_change_made_by_someone_else_returns_concurrency_conflict() // CNV-13, CNV-14
    {
        var fabio = User.Create(
            Login.Create("fabio.nunes").Value, EmailAddress.Create("fabio.nunes@example.com").Value, "Fabio Nunes", "Fabio Nunes");
        Guid brunoId;

        await using (var setupScope = factory.Services.CreateAsyncScope())
        {
            var db = setupScope.ServiceProvider.GetRequiredService<AppDbContext>();
            brunoId = (await GetOrCreateBrunoAsync(db, TestContext.Current.CancellationToken)).Id;
            db.Users.Add(fabio);
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        await using var scopeA = factory.Services.CreateAsyncScope();
        var dbA = scopeA.ServiceProvider.GetRequiredService<AppDbContext>();
        var fabioA = await dbA.Users.SingleAsync(u => u.Id == fabio.Id, TestContext.Current.CancellationToken);

        await using var scopeB = factory.Services.CreateAsyncScope();
        var dbB = scopeB.ServiceProvider.GetRequiredService<AppDbContext>();
        var fabioB = await dbB.Users.SingleAsync(u => u.Id == fabio.Id, TestContext.Current.CancellationToken);

        factory.CurrentUser.UserId = brunoId;
        fabioA.Deactivate(brunoId, DateTimeOffset.UtcNow);
        await dbA.SaveChangesAsync(TestContext.Current.CancellationToken);

        factory.CurrentUser.UserId = SystemIds.AdminUser;
        fabioB.Deactivate(SystemIds.AdminUser, DateTimeOffset.UtcNow);
        var unitOfWorkB = scopeB.ServiceProvider.GetRequiredService<IUnitOfWork>();

        var result = await unitOfWorkB.SaveChangesAsync(TestContext.Current.CancellationToken);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("concurrency_conflict");
        result.Error.Message.ShouldBe(
            "Este cadastro foi alterado por Bruno Lima enquanto você editava. Recarregue para ver a versão atual.");
        result.Error.Details.ShouldNotBeNull();
        result.Error.Details["updatedByName"].ShouldBe("Bruno Lima");
    }

    [Fact]
    public async Task A_refused_save_writes_nothing() // CNV-13
    {
        var gustavo = User.Create(
            Login.Create("gustavo.reis").Value, EmailAddress.Create("gustavo.reis@example.com").Value, "Gustavo Reis", "Gustavo Reis");
        Guid brunoId;

        await using (var setupScope = factory.Services.CreateAsyncScope())
        {
            var db = setupScope.ServiceProvider.GetRequiredService<AppDbContext>();
            brunoId = (await GetOrCreateBrunoAsync(db, TestContext.Current.CancellationToken)).Id;
            db.Users.Add(gustavo);
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        await using (var scopeA = factory.Services.CreateAsyncScope())
        await using (var scopeB = factory.Services.CreateAsyncScope())
        {
            var dbA = scopeA.ServiceProvider.GetRequiredService<AppDbContext>();
            var gustavoA = await dbA.Users.SingleAsync(u => u.Id == gustavo.Id, TestContext.Current.CancellationToken);
            var dbB = scopeB.ServiceProvider.GetRequiredService<AppDbContext>();
            var gustavoB = await dbB.Users.SingleAsync(u => u.Id == gustavo.Id, TestContext.Current.CancellationToken);

            factory.CurrentUser.UserId = brunoId;
            gustavoA.Deactivate(brunoId, DateTimeOffset.UtcNow);
            await dbA.SaveChangesAsync(TestContext.Current.CancellationToken);

            factory.CurrentUser.UserId = SystemIds.AdminUser;
            gustavoB.Deactivate(SystemIds.AdminUser, DateTimeOffset.UtcNow);
            var unitOfWorkB = scopeB.ServiceProvider.GetRequiredService<IUnitOfWork>();
            (await unitOfWorkB.SaveChangesAsync(TestContext.Current.CancellationToken)).IsFailure.ShouldBeTrue();
        }

        await using var verifyScope = factory.Services.CreateAsyncScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var saved = await verifyDb.Users.SingleAsync(u => u.Id == gustavo.Id, TestContext.Current.CancellationToken);

        saved.Status.ShouldBe(UserStatus.Inactive);
        saved.DeactivatedBy.ShouldBe(brunoId);
        saved.UpdatedBy.ShouldBe(brunoId);
    }

    [Fact]
    public async Task Saving_levels_over_a_change_made_by_someone_else_returns_concurrency_conflict() // CNV-13, CNV-14
    {
        var users = ScreenKey.Create(ScreenKeys.Users).Value;
        var profile = PermissionProfile.Create("Compras", "Equipe de compras");
        profile.SetLevel(users, AccessLevel.Editor);
        Guid brunoId;

        await using (var setupScope = factory.Services.CreateAsyncScope())
        {
            var db = setupScope.ServiceProvider.GetRequiredService<AppDbContext>();
            brunoId = (await GetOrCreateBrunoAsync(db, TestContext.Current.CancellationToken)).Id;
            db.PermissionProfiles.Add(profile);
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        await using (var scopeA = factory.Services.CreateAsyncScope())
        await using (var scopeB = factory.Services.CreateAsyncScope())
        {
            var dbA = scopeA.ServiceProvider.GetRequiredService<AppDbContext>();
            var profileA = await dbA.PermissionProfiles.SingleAsync(p => p.Id == profile.Id, TestContext.Current.CancellationToken);
            var dbB = scopeB.ServiceProvider.GetRequiredService<AppDbContext>();
            var profileB = await dbB.PermissionProfiles.SingleAsync(p => p.Id == profile.Id, TestContext.Current.CancellationToken);

            factory.CurrentUser.UserId = brunoId;
            profileA.SetLevel(users, AccessLevel.Reader);
            await dbA.SaveChangesAsync(TestContext.Current.CancellationToken);

            factory.CurrentUser.UserId = SystemIds.AdminUser;
            profileB.SetLevel(users, AccessLevel.Denied);
            var unitOfWorkB = scopeB.ServiceProvider.GetRequiredService<IUnitOfWork>();
            var result = await unitOfWorkB.SaveChangesAsync(TestContext.Current.CancellationToken);

            result.IsFailure.ShouldBeTrue();
            result.Error.Code.ShouldBe("concurrency_conflict");
            result.Error.Message.ShouldBe(
                "Este cadastro foi alterado por Bruno Lima enquanto você editava. Recarregue para ver a versão atual.");
        }

        await using var verifyScope = factory.Services.CreateAsyncScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var saved = await verifyDb.PermissionProfiles.SingleAsync(p => p.Id == profile.Id, TestContext.Current.CancellationToken);

        saved.GetLevel(users).ShouldBe(AccessLevel.Reader);
        saved.UpdatedBy.ShouldBe(brunoId);
    }

    // #10-T38
    [Fact]
    public async Task Saving_a_record_deleted_by_someone_else_returns_not_found() // API-16
    {
        var profile = PermissionProfile.Create("Excluído no meio", "Alguém exclui antes do salvamento");
        await using (var setupScope = factory.Services.CreateAsyncScope())
        {
            var db = setupScope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.PermissionProfiles.Add(profile);
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        await using var scopeA = factory.Services.CreateAsyncScope();
        var dbA = scopeA.ServiceProvider.GetRequiredService<AppDbContext>();
        var profileA = await dbA.PermissionProfiles.SingleAsync(p => p.Id == profile.Id, TestContext.Current.CancellationToken);

        await using (var scopeB = factory.Services.CreateAsyncScope())
        {
            var dbB = scopeB.ServiceProvider.GetRequiredService<AppDbContext>();
            var profileB = await dbB.PermissionProfiles.SingleAsync(p => p.Id == profile.Id, TestContext.Current.CancellationToken);
            dbB.PermissionProfiles.Remove(profileB);
            await dbB.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        profileA.ChangeDetails("Renomeado depois de excluído", string.Empty);
        var unitOfWorkA = scopeA.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var result = await unitOfWorkA.SaveChangesAsync(TestContext.Current.CancellationToken);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("not_found");
        result.Error.Message.ShouldBe("Registro não encontrado.");
    }

    // #117-T01
    [Fact]
    public async Task Adding_a_level_someone_else_just_added_returns_concurrency_conflict() // CNV-13
    {
        var users = ScreenKey.Create(ScreenKeys.Users).Value;
        var profile = PermissionProfile.Create("Nível acrescentado pelos dois", string.Empty);
        await SaveNewAsync(profile);

        var result = await SaveAfterBrunoAsync<PermissionProfile>(
            profile.Id,
            brunoChange: (_, read) => read.SetLevel(users, AccessLevel.Editor),
            adminChange: (_, read) => read.SetLevel(users, AccessLevel.Editor));

        ShouldBeConflictWithBruno(result);
        var saved = await ReadAsync<PermissionProfile>(profile.Id);
        saved.ShouldNotBeNull();
        saved.GetLevel(users).ShouldBe(AccessLevel.Editor);
        await ShouldBeLastSavedByBrunoAsync(saved);
    }

    // #117-T02
    [Fact]
    public async Task Removing_a_level_someone_else_just_removed_returns_concurrency_conflict() // CNV-13
    {
        var users = ScreenKey.Create(ScreenKeys.Users).Value;
        var profile = PermissionProfile.Create("Nível tirado pelos dois", string.Empty);
        profile.SetLevel(users, AccessLevel.Editor);
        await SaveNewAsync(profile);

        var result = await SaveAfterBrunoAsync<PermissionProfile>(
            profile.Id,
            brunoChange: (_, read) => read.SetLevel(users, AccessLevel.Denied),
            adminChange: (_, read) => read.SetLevel(users, AccessLevel.Denied));

        ShouldBeConflictWithBruno(result);
        var saved = await ReadAsync<PermissionProfile>(profile.Id);
        saved.ShouldNotBeNull();
        saved.Levels.ShouldBeEmpty();
        await ShouldBeLastSavedByBrunoAsync(saved);
    }

    // #117-T03
    [Fact]
    public async Task Swapping_a_profile_someone_else_just_swapped_returns_concurrency_conflict() // CNV-13
    {
        var oldProfile = PermissionProfile.Create("Perfil trocado pelos dois", string.Empty);
        var newProfile = PermissionProfile.Create("Perfil escolhido pelos dois", string.Empty);
        var noemi = User.Create(
            Login.Create("noemi.falcao").Value, EmailAddress.Create("noemi.falcao@example.com").Value, "Noemi Falcao", "Noemi Falcao");
        noemi.AssignProfiles([oldProfile.Id]);
        await SaveNewAsync(oldProfile, newProfile, noemi);

        var result = await SaveAfterBrunoAsync<User>(
            noemi.Id,
            brunoChange: (_, read) => read.AssignProfiles([newProfile.Id]),
            adminChange: (_, read) => read.AssignProfiles([newProfile.Id]));

        ShouldBeConflictWithBruno(result);
        var saved = await ReadAsync<User>(noemi.Id);
        saved.ShouldNotBeNull();
        saved.ProfileIds.ShouldBe([newProfile.Id]);
        await ShouldBeLastSavedByBrunoAsync(saved);
    }

    // #117-T04
    [Fact]
    public async Task Deleting_a_profile_that_just_lost_a_level_returns_concurrency_conflict() // CNV-13
    {
        var users = ScreenKey.Create(ScreenKeys.Users).Value;
        var profile = PermissionProfile.Create("Alterado antes da exclusão", string.Empty);
        profile.SetLevel(users, AccessLevel.Editor);
        await SaveNewAsync(profile);

        var result = await SaveAfterBrunoAsync<PermissionProfile>(
            profile.Id,
            brunoChange: (_, read) => read.SetLevel(users, AccessLevel.Denied),
            adminChange: (db, read) => db.Remove(read));

        ShouldBeConflictWithBruno(result);
        var saved = await ReadAsync<PermissionProfile>(profile.Id);
        saved.ShouldNotBeNull();
        saved.Levels.ShouldBeEmpty();
        await ShouldBeLastSavedByBrunoAsync(saved);
    }

    // #117-T05
    [Fact]
    public async Task Adding_a_level_to_a_profile_someone_else_just_deleted_returns_not_found() // API-16
    {
        var users = ScreenKey.Create(ScreenKeys.Users).Value;
        var profile = PermissionProfile.Create("Excluído antes do novo nível", string.Empty);
        await SaveNewAsync(profile);

        var result = await SaveAfterBrunoAsync<PermissionProfile>(
            profile.Id,
            brunoChange: (db, read) => db.Remove(read),
            adminChange: (_, read) => read.SetLevel(users, AccessLevel.Editor));

        ShouldBeNotFound(result);
    }

    // #117-T06
    [Fact]
    public async Task Deleting_a_profile_with_levels_someone_else_just_deleted_returns_not_found() // API-16
    {
        var profile = PermissionProfile.Create("Excluído pelos dois", string.Empty);
        profile.SetLevel(ScreenKey.Create(ScreenKeys.Users).Value, AccessLevel.Editor);
        await SaveNewAsync(profile);

        var result = await SaveAfterBrunoAsync<PermissionProfile>(
            profile.Id,
            brunoChange: (db, read) => db.Remove(read),
            adminChange: (db, read) => db.Remove(read));

        ShouldBeNotFound(result);
    }

    // #117-T07
    [Fact]
    public async Task A_refusal_without_a_version_change_stays_an_unexpected_error() // API-14
    {
        var joel = User.Create(
            Login.Create("joel.matos").Value, EmailAddress.Create("joel.matos@example.com").Value, "Joel Matos", "Joel Matos");
        await SaveNewAsync(joel);

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var read = await db.Users.SingleAsync(user => user.Id == joel.Id, TestContext.Current.CancellationToken);
        read.ChangeRecord(read.Login, read.Email, read.DisplayName, "Joel Matos da Silva", read.PersonalData);
        // The Admin already has a credential, so a second one is a refusal the unit of work does not know.
        db.Add(new UserCredential { Id = SystemIds.AdminUser });

        var exception = await Should.ThrowAsync<DbUpdateException>(
            () => unitOfWork.SaveChangesAsync(TestContext.Current.CancellationToken));

        var postgresException = exception.InnerException.ShouldBeOfType<PostgresException>();
        postgresException.SqlState.ShouldBe("23505");
        postgresException.ConstraintName.ShouldBe("pk_user_credentials");
    }

    private async Task SaveNewAsync(params AuditedAggregate[] records)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.AddRange(records);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    // Both read the record before either saves. Bruno saves first; the result is the one of the Admin's save.
    private async Task<Result> SaveAfterBrunoAsync<TAggregate>(
        Guid id, Action<AppDbContext, TAggregate> brunoChange, Action<AppDbContext, TAggregate> adminChange)
        where TAggregate : AuditedAggregate
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await using var brunoScope = factory.Services.CreateAsyncScope();
        await using var adminScope = factory.Services.CreateAsyncScope();
        var brunoDb = brunoScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var adminDb = adminScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var bruno = await GetOrCreateBrunoAsync(brunoDb, cancellationToken);
        var readByBruno = await brunoDb.FindAsync<TAggregate>([id], cancellationToken);
        var readByAdmin = await adminDb.FindAsync<TAggregate>([id], cancellationToken);

        factory.CurrentUser.UserId = bruno.Id;
        brunoChange(brunoDb, readByBruno.ShouldNotBeNull());
        await brunoDb.SaveChangesAsync(cancellationToken);

        factory.CurrentUser.UserId = SystemIds.AdminUser;
        adminChange(adminDb, readByAdmin.ShouldNotBeNull());
        return await adminScope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(cancellationToken);
    }

    private async Task<TAggregate?> ReadAsync<TAggregate>(Guid id)
        where TAggregate : AuditedAggregate
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.FindAsync<TAggregate>([id], TestContext.Current.CancellationToken);
    }

    private static void ShouldBeConflictWithBruno(Result result)
    {
        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("concurrency_conflict");
        result.Error.Message.ShouldBe(
            "Este cadastro foi alterado por Bruno Lima enquanto você editava. Recarregue para ver a versão atual.");
        result.Error.Details.ShouldNotBeNull();
        result.Error.Details["updatedByName"].ShouldBe("Bruno Lima");
    }

    private static void ShouldBeNotFound(Result result)
    {
        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("not_found");
        result.Error.Message.ShouldBe("Registro não encontrado.");
    }

    private async Task ShouldBeLastSavedByBrunoAsync(AuditedAggregate saved)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var bruno = await GetOrCreateBrunoAsync(db, TestContext.Current.CancellationToken);
        saved.UpdatedBy.ShouldBe(bruno.Id);
    }

    // Bruno Lima is the conflict's actor, and must exist in `users` because the authorship columns are
    // foreign keys to it. The display name is unique across the shared database, so both tests reuse
    // the same row instead of each creating their own "Bruno Lima".
    private static async Task<User> GetOrCreateBrunoAsync(AppDbContext db, CancellationToken cancellationToken)
    {
        var normalizedDisplayName = TextNormalization.Normalize("Bruno Lima");
        var existing = await db.Users.FirstOrDefaultAsync(
            u => u.NormalizedDisplayName == normalizedDisplayName, cancellationToken);
        if (existing is not null)
        {
            return existing;
        }

        var bruno = User.Create(
            Login.Create("bruno.lima.cc").Value, EmailAddress.Create("bruno.lima.cc@example.com").Value, "Bruno Lima", "Bruno Lima");
        db.Users.Add(bruno);
        await db.SaveChangesAsync(cancellationToken);
        return bruno;
    }
}
