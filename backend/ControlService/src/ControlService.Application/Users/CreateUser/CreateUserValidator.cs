using ControlService.Application.Auth;
using FluentValidation;

namespace ControlService.Application.Users.CreateUser;

public sealed class CreateUserValidator : AbstractValidator<CreateUserCommand>
{
    public CreateUserValidator(AuthSettings settings, TimeProvider timeProvider)
    {
        // Without the override, the error path of a field would be `record.cpf` instead of `cpf` (API-13).
        RuleFor(command => command.Record).SetValidator(new UserRecordValidator(timeProvider)).OverridePropertyName(string.Empty);
        RuleFor(command => command.TemporaryPassword).MustBeATemporaryPassword(settings);
    }
}
