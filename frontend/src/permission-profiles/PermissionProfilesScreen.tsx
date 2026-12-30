import { useState } from "react";
import { canEdit } from "../common/access";
import type { ScreenProps } from "../common/screen";
import { ProfileForm } from "./ProfileForm";
import { ProfileFormRefused } from "./ProfileFormRefused";
import { ProfileList } from "./ProfileList";

export function PermissionProfilesScreen(props: ScreenProps) {
  return props.isNew ? <NewProfile {...props} /> : <ProfileList {...props} />;
}

/**
 * The level counts when the form opens: whoever loses it afterwards keeps what was typed, and
 * the server refuses the save (PERM-14, PERM-26).
 */
function NewProfile({
  level,
  areas,
  onBack,
  onSaved,
  onFormStateChange,
}: ScreenProps) {
  const [isAllowed] = useState(() => canEdit(level));

  return isAllowed ? (
    <ProfileForm
      areas={areas}
      onBack={onBack}
      onSaved={onSaved}
      onStateChange={onFormStateChange}
    />
  ) : (
    <ProfileFormRefused onBack={onBack} />
  );
}
