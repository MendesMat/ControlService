using ControlService.Domain.Common;

namespace ControlService.Application.Common;

/// <summary>Persists the changes tracked by the current unit of work, translating the refusals the database may
/// still make: a concurrency conflict (concurrency_conflict), a record deleted meanwhile (not_found), a login or
/// name that another save just took (validation_failed), and a profile assigned while being deleted (profile_in_use).
/// A user saved with a profile just deleted is saved again without it. Any other refusal goes on as an
/// exception.</summary>
public interface IUnitOfWork
{
    Task<Result> SaveChangesAsync(CancellationToken cancellationToken);
}
