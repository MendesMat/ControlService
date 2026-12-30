import type { ScreenLevel } from "../common/access";
import { ApiError } from "../common/ApiError";
import {
  deleteWithSession,
  getWithSession,
  postWithSession,
  putWithSession,
} from "../common/session";

export type ProfileSummary = {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  userCount: number;
  grantedCount: number;
  screenCount: number;
};

const url = "/api/v1/permission-profiles";

export function listProfiles() {
  return getWithSession<ProfileSummary[]>(url);
}

export type ProfileData = {
  name: string;
  description: string;
  levels: ScreenLevel[];
};

export type Profile = ProfileData & {
  id: string;
  version: string;
  isSystem: boolean;
  createdAt: string;
  createdByName: string;
  updatedAt: string;
  updatedByName: string;
};

export function getProfile(id: string) {
  return getWithSession<Profile>(`${url}/${id}`);
}

export function createProfile(data: ProfileData) {
  return postWithSession<{ name: string }>(url, data);
}

export function updateProfile(id: string, data: ProfileData, version: string) {
  return putWithSession<{ name: string }>(`${url}/${id}`, data, version);
}

export function deleteProfile(id: string, version: string) {
  return deleteWithSession(`${url}/${id}`, version);
}

/** Someone still has the profile, so it cannot be deleted; the message says who (PERM-20). */
export function isProfileInUse(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === "profile_in_use";
}
