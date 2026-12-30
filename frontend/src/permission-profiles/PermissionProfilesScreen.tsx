import type { ScreenProps } from "../common/screen";
import { ProfileList } from "./ProfileList";

export function PermissionProfilesScreen(props: ScreenProps) {
  return <ProfileList {...props} />;
}
