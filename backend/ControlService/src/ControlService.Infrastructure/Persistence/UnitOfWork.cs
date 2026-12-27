using ControlService.Application.Common;
using ControlService.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace ControlService.Infrastructure.Persistence;

public sealed class UnitOfWork(AppDbContext dbContext) : IUnitOfWork
{
    public async Task<Result> SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            return Result.Success();
        }
        catch (DbUpdateException)
        {
            var conflict = await FindConflictAsync(cancellationToken);
            if (conflict is null)
            {
                throw;
            }

            return Result.Failure(conflict);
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

    private async Task<Error> ConcurrencyConflictAsync(Guid updatedBy, CancellationToken cancellationToken)
    {
        var updatedByUser = await dbContext.Users.AsNoTracking().SingleAsync(user => user.Id == updatedBy, cancellationToken);

        return new Error(
            "concurrency_conflict",
            $"Este cadastro foi alterado por {updatedByUser.DisplayName} enquanto você editava. Recarregue para ver a versão atual.",
            Details: new Dictionary<string, object?> { ["updatedByName"] = updatedByUser.DisplayName });
    }
}
