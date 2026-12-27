using ControlService.Application.Auth;

namespace ControlService.Application.Tests.Fakes;

/// <summary>Holds one password per user. Lockout counting is Identity's job and is tested against
/// the real store; here a test scripts the outcome it needs.</summary>
internal sealed class FakeCredentialStore : ICredentialStore
{
    private readonly Dictionary<Guid, string> _passwords = [];
    private readonly Dictionary<Guid, DateTimeOffset> _lockouts = [];
    private readonly HashSet<Guid> _mustChange = [];
    private readonly Dictionary<Guid, string> _securityStamps = [];

    /// <summary>What happens right after a password is written, such as the client giving up on the request.</summary>
    public Action? AfterSave { get; set; }

    /// <summary>What another request does right before the next reset writes the temporary password. It runs once.</summary>
    public Func<Task>? BeforeNextReset { get; set; }

    /// <summary>What another request does right after the next reset writes the temporary password. It runs once.</summary>
    public Func<Task>? AfterNextReset { get; set; }

    public void SetPassword(Guid userId, string password)
    {
        _passwords[userId] = password;
        _securityStamps[userId] = Guid.NewGuid().ToString();
    }

    public void RequirePasswordChange(Guid userId) => _mustChange.Add(userId);

    public void LockOutUntil(Guid userId, DateTimeOffset lockoutEnd) => _lockouts[userId] = lockoutEnd;

    public void AddWithTemporaryPassword(Guid userId, string temporaryPassword)
    {
        SetPassword(userId, temporaryPassword);
        _mustChange.Add(userId);
    }

    public Task<CredentialCheck> CheckPasswordAsync(Guid userId, string password, CancellationToken cancellationToken)
    {
        if (_lockouts.TryGetValue(userId, out var lockoutEnd))
        {
            return Task.FromResult(CredentialCheck.LockedOut(lockoutEnd));
        }

        return Task.FromResult(_passwords.TryGetValue(userId, out var stored) && stored == password
            ? CredentialCheck.Succeeded(_securityStamps[userId])
            : CredentialCheck.Failed);
    }

    public Task<string?> ReplacePasswordAsync(
        Guid userId, string newPassword, string expectedSecurityStamp, CancellationToken cancellationToken)
    {
        if (_securityStamps.GetValueOrDefault(userId) != expectedSecurityStamp)
        {
            return Task.FromResult<string?>(null);
        }

        SetPassword(userId, newPassword);
        _mustChange.Remove(userId);
        AfterSave?.Invoke();
        cancellationToken.ThrowIfCancellationRequested();
        return Task.FromResult<string?>(_securityStamps[userId]);
    }

    public async Task ResetPasswordAsync(Guid userId, string temporaryPassword, CancellationToken cancellationToken)
    {
        if (BeforeNextReset is { } earlierRequest)
        {
            BeforeNextReset = null;
            await earlierRequest();
        }
        AddWithTemporaryPassword(userId, temporaryPassword);
        _lockouts.Remove(userId);
        AfterSave?.Invoke();
        cancellationToken.ThrowIfCancellationRequested();
        if (AfterNextReset is { } concurrentRequest)
        {
            AfterNextReset = null;
            await concurrentRequest();
        }
    }

    public Task<string?> GetSecurityStampAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(_securityStamps.GetValueOrDefault(userId));

    public Task<bool> IsCurrentSecurityStampAsync(Guid userId, string securityStamp, CancellationToken cancellationToken) =>
        Task.FromResult(_securityStamps.TryGetValue(userId, out var stored) && stored == securityStamp);

    public Task<bool> IsCurrentPasswordAsync(Guid userId, string password, CancellationToken cancellationToken) =>
        Task.FromResult(_passwords.TryGetValue(userId, out var stored) && stored == password);

    public Task<bool> MustChangePasswordAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(_mustChange.Contains(userId));
}
