import type { ScreenProps } from "../common/screen";
import { ProfileForm } from "./ProfileForm";
import { ProfileList } from "./ProfileList";

export function PermissionProfilesScreen(props: ScreenProps) {
  return props.isNew ? (
    <ProfileForm onBack={props.onBack} />
  ) : (
    <ProfileList {...props} />
  );
}
