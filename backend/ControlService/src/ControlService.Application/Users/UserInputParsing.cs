using System.Globalization;
using ControlService.Domain.Common;
using ControlService.Domain.Users;

namespace ControlService.Application.Users;

/// <summary>Turns the text the person typed into the domain's value objects. It runs after the validator, so a
/// value that is not blank is already known to be valid.</summary>
internal static class UserInputParsing
{
    public const string BirthDateFormat = "yyyy-MM-dd";

    public static bool TryParseBirthDate(string text, out DateOnly date) =>
        DateOnly.TryParseExact(text.Trim(), BirthDateFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out date);

    public static PersonalData ToPersonalData(this UserRecordInput record) => PersonalData.Create(
        Optional(record.Cpf, Cpf.Create),
        record.Rg,
        TryParseBirthDate(record.BirthDate, out var birthDate) ? birthDate : null,
        Optional(record.BloodType, BloodType.Create),
        Optional(record.Phone, PhoneNumber.Create),
        Address.Create(
            Optional(record.Address.Cep, Cep.Create),
            record.Address.Street,
            record.Address.Number,
            record.Address.Complement,
            record.Address.District,
            record.Address.City),
        EmergencyContact.Create(
            record.EmergencyContact.Name,
            record.EmergencyContact.Relationship,
            Optional(record.EmergencyContact.Phone, PhoneNumber.Create)));

    private static T? Optional<T>(string text, Func<string, Result<T>> create)
        where T : class =>
        string.IsNullOrWhiteSpace(text) ? null : create(text).Value;
}
