import {
  getWithSession,
  postWithSession,
  putWithSession,
} from "../common/session";
import type { requestOf } from "./userValues";

export type UserSummary = {
  id: string;
  login: string;
  displayName: string;
  fullName: string;
  status: "active" | "inactive";
  isSystem: boolean;
  profileNames: string[];
};

export type UserPage = {
  items: UserSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
};

export type StatusFilter = "active" | "inactive" | "all";

export type UserSearch = {
  page: number;
  search: string;
  status: StatusFilter;
};

export const pageSize = 10;

/** A POST, so the searched text, which may be part of a CPF, never goes in the address (API-04). */
export function searchUsers({ page, search, status }: UserSearch) {
  return postWithSession<UserPage>("/api/v1/users/search", {
    page,
    pageSize,
    search,
    status,
  });
}

/** The name goes in the body, never in the address (API-04). No login means no suggestion (USR-15). */
export function suggestLogin(fullName: string) {
  return postWithSession<{ login: string }>("/api/v1/users/login-suggestion", {
    fullName,
  });
}

export type ProfileOption = {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
};

/** Only what the form shows; anyone who registers users may read it (PERM-04). */
export function listProfiles() {
  return getWithSession<ProfileOption[]>("/api/v1/permission-profiles");
}

type Address = {
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
};

export type User = {
  id: string;
  version: string;
  login: string;
  email: string;
  status: "active" | "inactive";
  isSystem: boolean;
  deactivatedAt: string;
  deactivatedByName: string;
  createdAt: string;
  createdByName: string;
  updatedAt: string;
  updatedByName: string;
  fullName: string;
  displayName: string;
  cpf: string;
  rg: string;
  birthDate: string;
  bloodType: string;
  phone: string;
  address: Address;
  emergencyContact: { name: string; relationship: string; phone: string };
  profileIds: string[];
};

export function getUser(id: string) {
  return getWithSession<User>(`/api/v1/users/${id}`);
}

type UserData = ReturnType<typeof requestOf>;

export function createUser(data: UserData & { temporaryPassword: string }) {
  return postWithSession<{ displayName: string }>("/api/v1/users", data);
}

/** Replaces the whole record, if it is still the version that was read (CNV-12). */
export function updateUser(id: string, data: UserData, version: string) {
  return putWithSession<{ displayName: string }>(
    `/api/v1/users/${id}`,
    data,
    version,
  );
}

function changeStatus(
  action: "deactivate" | "reactivate",
  id: string,
  version: string,
) {
  return postWithSession<{ displayName: string }>(
    `/api/v1/users/${id}/${action}`,
    undefined,
    version,
  );
}

/** Ends every session of the person (AUTH-21). */
export function deactivateUser(id: string, version: string) {
  return changeStatus("deactivate", id, version);
}

export function reactivateUser(id: string, version: string) {
  return changeStatus("reactivate", id, version);
}

/** AUTH-29. The password is not part of the record, so no version is sent. */
export function resetUserPassword(id: string, temporaryPassword: string) {
  return postWithSession<void>(`/api/v1/users/${id}/reset-password`, {
    temporaryPassword,
  });
}
