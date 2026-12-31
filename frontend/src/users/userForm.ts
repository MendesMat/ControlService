import { digitsOf, masked } from "../common/masks";

/** What is typed in the form, by the path under which the API reports the error of each field. */
export const emptyUser = {
  fullName: "",
  displayName: "",
  cpf: "",
  rg: "",
  birthDate: "",
  bloodType: "",
  login: "",
  temporaryPassword: "",
  email: "",
  phone: "",
  "address.cep": "",
  "address.street": "",
  "address.number": "",
  "address.complement": "",
  "address.district": "",
  "address.city": "",
  "emergencyContact.name": "",
  "emergencyContact.relationship": "",
  "emergencyContact.phone": "",
};

export type UserValues = typeof emptyUser;

export type UserField = keyof UserValues;

export type UserErrors = Partial<Record<UserField, string>>;

/** The fields as they appear on the screen. */
export const screenOrder = Object.keys(emptyUser) as UserField[];

/** A date goes as `YYYY-MM-DD`; an incomplete one goes as typed, for the API to refuse (USR-37). */
function isoDate(typed: string) {
  const digits = digitsOf(typed);
  if (digits.length !== 8) return typed;

  const [day, month, year] = masked("date", digits).split("/");
  return `${year}-${month}-${day}`;
}

/** The record as the API takes it: the masked numbers go digits only (CNV-07). */
export function requestOf(values: UserValues, profileIds: string[]) {
  return {
    login: values.login,
    email: values.email,
    fullName: values.fullName,
    displayName: values.displayName,
    cpf: digitsOf(values.cpf),
    rg: values.rg,
    birthDate: isoDate(values.birthDate),
    bloodType: values.bloodType,
    phone: digitsOf(values.phone),
    address: {
      cep: digitsOf(values["address.cep"]),
      street: values["address.street"],
      number: values["address.number"],
      complement: values["address.complement"],
      district: values["address.district"],
      city: values["address.city"],
    },
    emergencyContact: {
      name: values["emergencyContact.name"],
      relationship: values["emergencyContact.relationship"],
      phone: digitsOf(values["emergencyContact.phone"]),
    },
    profileIds,
    temporaryPassword: values.temporaryPassword,
  };
}
