using ControlService.Application.Common;
using ControlService.Application.PermissionProfiles;
using ControlService.Application.Users;
using ControlService.Domain.Common;
using ControlService.Domain.PermissionProfiles;
using ControlService.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ControlService.Infrastructure.Persistence;

public sealed class UnitOfWork(AppDbContext dbContext, IUserRepository users) : IUnitOfWork
{
    public async Task<Result> SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            return Result.Success();
        }
        catch (DbUpdateException exception)
        {
            var refusal = await FindConflictAsync(cancellationToken);
            if (refusal is null && exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                refusal = await FindDuplicateAsync(cancellationToken);
            }

            if (refusal is null && exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.RestrictViolation })
            {
                refusal = await FindProfileInUseAsync(cancellationToken);
            }

            if (refusal is not null)
            {
                return Result.Failure(refusal);
            }

            // Ends, because it only saves again after dropping at least one profile.
            if (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation }
                && await DiscardDeletedProfilesAsync(cancellationToken))
            {
                return await SaveChangesAsync(cancellationToken);
            }

            throw;
        }
    }

    // The refused row may belong to an owned list, which has neither version nor author, so the conflict is
    // recognized by the record itself: its version in the database is no longer the one that was read (CNV-13).
    private async Task<Error?> FindConflictAsync(CancellationToken cancellationToken)
    {
        var changedRecords = dbContext.ChangeTracker.Entries<AuditedAggregate>()
            .Where(entry => entry.State is EntityState.Modified or EntityState.Deleted)
            .ToList();

        foreach (var record in changedRecords)
        {
            var databaseValues = await record.GetDatabaseValuesAsync(cancellationToken);
            if (databaseValues is null)
            {
                return CommonErrors.NotFound;
            }

            var currentVersion = databaseValues.GetValue<uint>(nameof(AuditedAggregate.Version));
            if (currentVersion != record.Property(aggregate => aggregate.Version).OriginalValue)
            {
                var updatedBy = databaseValues.GetValue<Guid>(nameof(AuditedAggregate.UpdatedBy));
                return await ConcurrencyConflictAsync(updatedBy, cancellationToken);
            }
        }

        return null;
    }

    // The handlers check for duplicates before saving, but two saves that cross both pass that check, and the unique
    // index refuses the second (USR-03, USR-06, PERM-17). The record that holds the value is looked up, since the
    // message needs it and the database names only the first index violated.
    private async Task<Error?> FindDuplicateAsync(CancellationToken cancellationToken) =>
        await FindDuplicateUserAsync(cancellationToken) ?? await FindDuplicateProfileAsync(cancellationToken);

    private async Task<Error?> FindDuplicateUserAsync(CancellationToken cancellationToken)
    {
        foreach (var user in SavedRecords<User>())
        {
            var others = dbContext.Users.AsNoTracking().Where(other => other.Id != user.Id);
            var loginOwner = await others.SingleOrDefaultAsync(other => other.Login == user.Login, cancellationToken);
            var displayNameOwner = await others.SingleOrDefaultAsync(
                other => other.NormalizedDisplayName == user.NormalizedDisplayName, cancellationToken);
            if (loginOwner is not null || displayNameOwner is not null)
            {
                return UserErrors.Duplicates(loginOwner?.Login.Value, displayNameOwner?.DisplayName);
            }
        }

        return null;
    }

    private async Task<Error?> FindDuplicateProfileAsync(CancellationToken cancellationToken)
    {
        foreach (var profile in SavedRecords<PermissionProfile>())
        {
            var nameOwner = await dbContext.PermissionProfiles.AsNoTracking().SingleOrDefaultAsync(
                other => other.Id != profile.Id && other.NormalizedName == profile.NormalizedName, cancellationToken);
            if (nameOwner is not null)
            {
                return PermissionProfileErrors.NameTaken(nameOwner.Name);
            }
        }

        return null;
    }

    // The handler checks that nobody has the profile before deleting it, but a save that assigns it may cross,
    // and the foreign key refuses the delete (PERM-20).
    private async Task<Error?> FindProfileInUseAsync(CancellationToken cancellationToken)
    {
        var deletedProfiles = dbContext.ChangeTracker.Entries<PermissionProfile>()
            .Where(entry => entry.State == EntityState.Deleted)
            .Select(entry => entry.Entity.Id)
            .ToList();

        foreach (var profileId in deletedProfiles)
        {
            var userNames = await users.ListDisplayNamesByProfileAsync(profileId, cancellationToken);
            if (userNames.Count > 0)
            {
                return PermissionProfileErrors.InUse(userNames);
            }
        }

        return null;
    }

    // A profile may be deleted between the handler reading it and the save. Its id is then one that does not exist,
    // and those are discarded (USR-13). The foreign key that refused may be another one, so the missing profile is
    // looked up instead of assumed.
    private async Task<bool> DiscardDeletedProfilesAsync(CancellationToken cancellationToken)
    {
        var discarded = false;
        foreach (var user in SavedRecords<User>())
        {
            var assigned = user.ProfileIds;
            var existing = await dbContext.PermissionProfiles.AsNoTracking()
                .Where(profile => assigned.Contains(profile.Id))
                .Select(profile => profile.Id)
                .ToListAsync(cancellationToken);
            if (existing.Count < assigned.Count)
            {
                discarded |= user.AssignProfiles(existing).IsSuccess;
            }
        }

        return discarded;
    }

    private List<TAggregate> SavedRecords<TAggregate>()
        where TAggregate : AuditedAggregate =>
        dbContext.ChangeTracker.Entries<TAggregate>()
            .Where(entry => entry.State is EntityState.Added or EntityState.Modified)
            .Select(entry => entry.Entity)
            .ToList();

    private async Task<Error> ConcurrencyConflictAsync(Guid updatedBy, CancellationToken cancellationToken)
    {
        var updatedByUser = await dbContext.Users.AsNoTracking().SingleAsync(user => user.Id == updatedBy, cancellationToken);

        return new Error(
            "concurrency_conflict",
            $"Este cadastro foi alterado por {updatedByUser.DisplayName} enquanto você editava. Recarregue para ver a versão atual.",
            Details: new Dictionary<string, object?> { ["updatedByName"] = updatedByUser.DisplayName });
    }
}
