import type { ScreenProps } from "../common/screen";
import { NewUser } from "./NewUser";
import { UserList } from "./UserList";

export function UsersScreen(props: ScreenProps) {
  if (props.view.kind === "new") return <NewUser {...props} />;

  return <UserList {...props} />;
}
