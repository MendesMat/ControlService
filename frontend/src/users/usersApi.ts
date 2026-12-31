import { getWithSession, postWithSession } from "../common/session";
import type { requestOf } from "./userForm";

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

export function createUser(data: ReturnType<typeof requestOf>) {
  return postWithSession<{ displayName: string }>("/api/v1/users", data);
}
