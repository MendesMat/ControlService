import type { ScreenLevel } from "../common/access";
import { getWithSession, postWithSession } from "../common/session";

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

export function createProfile(data: ProfileData) {
  return postWithSession<{ name: string }>(url, data);
}
