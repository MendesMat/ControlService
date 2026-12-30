import { getWithSession } from "../common/session";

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
