import type { ScreenProps } from "../common/screen";
import { NewProfile } from "./NewProfile";
import { ProfileList } from "./ProfileList";
import { ProfileRecord } from "./ProfileRecord";
import { ReadAgain } from "../common/ReadAgain";

export function PermissionProfilesScreen(props: ScreenProps) {
  const { view } = props;
  if (view.kind === "list") return <ProfileList {...props} />;
  if (view.kind === "new") {
    return <NewProfile {...props} copyOf={view.copyOf} />;
  }

  return (
    <ReadAgain>
      {(readAgain) => (
        <ProfileRecord {...props} id={view.id} onReadAgain={readAgain} />
      )}
    </ReadAgain>
  );
}
