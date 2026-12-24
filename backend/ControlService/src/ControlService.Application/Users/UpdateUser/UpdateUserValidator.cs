using FluentValidation;

namespace ControlService.Application.Users.UpdateUser;

public sealed class UpdateUserValidator : AbstractValidator<UpdateUserCommand>
{
    public UpdateUserValidator(TimeProvider timeProvider)
    {
        // Without the override, the error path of a field would be `record.cpf` instead of `cpf` (API-13).
        RuleFor(command => command.Record).SetValidator(new UserRecordValidator(timeProvider)).OverridePropertyName(string.Empty);
    }
}
