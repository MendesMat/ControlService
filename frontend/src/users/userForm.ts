import { digitsOf, masked } from "../common/masks";
import type { User } from "./usersApi";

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

/** A stored date, shown as it is typed (CNV-21). */
function typedDate(iso: string) {
  const [year, month, day] = iso.split("-");

  return iso ? `${day}/${month}/${year}` : "";
}

/** A stored record as the form shows it. */
export function valuesOf(user: User): UserValues {
  const { address, emergencyContact } = user;

  return {
    fullName: user.fullName,
    displayName: user.displayName,
    cpf: masked("cpf", user.cpf),
    rg: user.rg,
    birthDate: typedDate(user.birthDate),
    bloodType: user.bloodType,
    login: user.login,
    temporaryPassword: "",
    email: user.email,
    phone: masked("phone", user.phone),
    "address.cep": masked("cep", address.cep),
    "address.street": address.street,
    "address.number": address.number,
    "address.complement": address.complement,
    "address.district": address.district,
    "address.city": address.city,
    "emergencyContact.name": emergencyContact.name,
    "emergencyContact.relationship": emergencyContact.relationship,
    "emergencyContact.phone": masked("phone", emergencyContact.phone),
  };
}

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
