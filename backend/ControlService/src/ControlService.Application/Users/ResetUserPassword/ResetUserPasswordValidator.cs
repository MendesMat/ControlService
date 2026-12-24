using ControlService.Application.Auth;
using FluentValidation;

namespace ControlService.Application.Users.ResetUserPassword;

public sealed class ResetUserPasswordValidator : AbstractValidator<ResetUserPasswordCommand>
{
    public ResetUserPasswordValidator(AuthSettings settings) =>
        RuleFor(command => command.TemporaryPassword).MustBeATemporaryPassword(settings);
}
