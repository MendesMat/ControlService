import { ReadAgain } from "../common/ReadAgain";
import type { ScreenProps } from "../common/screen";
import { NewUser } from "./NewUser";
import { UserList } from "./UserList";
import { UserRecord } from "./UserRecord";

export function UsersScreen(props: ScreenProps) {
  const { view } = props;
  if (view.kind === "new") return <NewUser {...props} />;
  if (view.kind === "record") {
    return (
      <ReadAgain>
        {(readAgain) => (
          <UserRecord {...props} id={view.id} onReadAgain={readAgain} />
        )}
      </ReadAgain>
    );
  }

  return <UserList {...props} />;
}
