using ControlService.Domain.Common;

namespace ControlService.Application.Common;

/// <summary>Persists the changes tracked by the current unit of work, translating the refusals the database may
/// still make: a concurrency conflict (concurrency_conflict), a record deleted meanwhile (not_found), and a login or
/// name that another save just took (validation_failed). Any other refusal goes on as an exception.</summary>
public interface IUnitOfWork
{
    Task<Result> SaveChangesAsync(CancellationToken cancellationToken);
}
