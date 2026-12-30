import { postWithSession } from "../common/session";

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
