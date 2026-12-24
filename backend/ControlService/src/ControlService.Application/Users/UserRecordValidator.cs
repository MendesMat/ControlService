using System.Linq.Expressions;
using ControlService.Application.Common;
using ControlService.Domain.Common;
using ControlService.Domain.Users;
using FluentValidation;

namespace ControlService.Application.Users;

/// <summary>The rules of users.md for the record, the same to register and to change a user. Only the ones that need
/// nothing but the typed values: the ones that need the database (USR-03, USR-06) are in the handlers. A message is
/// verbatim from the feature document: the value objects hold the ones of formats.</summary>
public sealed class UserRecordValidator : AbstractValidator<UserRecordInput>
{
    public UserRecordValidator(TimeProvider timeProvider)
    {
        RuleFor(record => record.FullName).NotEmpty().WithMessage("Informe o nome completo."); // USR-01
        RuleFor(record => record.DisplayName).NotEmpty().WithMessage("Informe como o nome vai aparecer no sistema."); // USR-02
        RuleFor(record => record.Login).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Informe o login.") // USR-04
            .Custom((login, context) => Check(Login.Create(login), context)); // USR-05

        RuleFor(record => record.Email).Custom((email, context) => Check(EmailAddress.Create(email), context)); // USR-07
        RuleFor(record => record.BirthDate).Custom((text, context) =>
        {
            if (string.IsNullOrWhiteSpace(text))
            {
                return;
            }

            if (!UserInputParsing.TryParseBirthDate(text, out var birthDate))
            {
                context.AddFailure("Esta data de nascimento não é válida."); // USR-37
            }
            else if (birthDate > BrasiliaTime.Today(timeProvider))
            {
                context.AddFailure("A data de nascimento não pode ser no futuro."); // USR-09
            }
        });
        WhenFilledIn(record => record.Cpf, Cpf.Create); // USR-08
        WhenFilledIn(record => record.Phone, PhoneNumber.Create); // USR-10
        WhenFilledIn(record => record.BloodType, BloodType.Create); // USR-26
        WhenFilledIn(record => record.Address.Cep, Cep.Create); // USR-11
        WhenFilledIn(record => record.EmergencyContact.Phone, PhoneNumber.Create); // USR-12
    }

    // An optional field is checked only when something was typed in it.
    private void WhenFilledIn<T>(Expression<Func<UserRecordInput, string>> field, Func<string, Result<T>> create)
    {
        var read = field.Compile();
        RuleFor(field)
            .Custom((value, context) => Check(create(value), context))
            .When(record => !string.IsNullOrWhiteSpace(read(record)));
    }

    private static void Check<T>(Result<T> result, ValidationContext<UserRecordInput> context)
    {
        if (result.IsFailure)
        {
            context.AddFailure(result.Error.Message);
        }
    }
}
