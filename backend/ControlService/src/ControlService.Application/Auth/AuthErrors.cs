using ControlService.Domain.Common;

namespace ControlService.Application.Auth;

/// <summary>The authentication and access errors and their Portuguese messages, verbatim from
/// docs/product/features/authentication.md and permission-profiles.md.</summary>
public static class AuthErrors
{
    public static Error InvalidCredentials { get; } = new("invalid_credentials", "Login ou senha incorretos.");

    public static Error PasswordChangeRequired { get; } = new(
        "password_change_required", "Por segurança, a senha temporária precisa ser trocada antes de continuar.");

    public static Error TooManyRequests(int retryAfterSeconds) => new(
        "locked_out",
        "Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente de novo.",
        Details: new Dictionary<string, object?> { ["retryAfterSeconds"] = retryAfterSeconds });

    public static Error SessionExpired { get; } = new(
        "session_expired", "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.");

    public static Error AccountInactive { get; } = new(
        "account_inactive", "Este acesso está desativado. Fale com o responsável pelo sistema.");

    /// <summary>The operation needs a level the person does not have on the screen (PERM-26).</summary>
    public static Error Forbidden { get; } = new(
        "forbidden", "Você não tem permissão para fazer isso. Se precisar, fale com o responsável pelo sistema.");

    public static Error PasswordAlreadyCreated { get; } = new(
        "forbidden", "Sua senha já foi criada. Para trocá-la, fale com o responsável pelo sistema.");

    public static Error NewPasswordEqualsTemporary { get; } = new(
        "validation_failed",
        "Alguns campos precisam ser corrigidos.",
        Fields: new Dictionary<string, string[]> { ["password"] = ["A nova senha precisa ser diferente da senha temporária."] });

    public static Error LockedOut(int lockoutMinutes, int retryAfterSeconds) => new(
        "locked_out",
        $"Muitas tentativas sem sucesso. Aguarde {lockoutMinutes} minutos e tente de novo.",
        Details: new Dictionary<string, object?> { ["retryAfterSeconds"] = retryAfterSeconds });
}
