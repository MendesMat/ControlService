using ControlService.Application.Auth;
using FluentValidation;

namespace ControlService.Application.Users;

/// <summary>The rule of a temporary password, the same to register a user and to reset a password (USR-35, AUTH-16).</summary>
internal static class TemporaryPasswordRule
{
    public static IRuleBuilderOptions<TCommand, string> MustBeATemporaryPassword<TCommand>(
        this IRuleBuilderInitial<TCommand, string> password, AuthSettings settings) =>
        password.Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Informe a senha temporária.")
            .MinimumLength(settings.PasswordMinLength)
            .WithMessage($"A senha precisa ter pelo menos {settings.PasswordMinLength} caracteres.");
}
