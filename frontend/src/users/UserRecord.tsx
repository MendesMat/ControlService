import { useEffect, useEffectEvent } from "react";
import { PageTitle } from "../common/PageTitle";
import { RecordNotRead } from "../common/RecordNotRead";
import type { ScreenProps } from "../common/screen";
import { useRecord } from "../common/useRecord";
import { RecordForm } from "./RecordForm";
import { getUser } from "./usersApi";

type UserRecordProps = ScreenProps & {
  id: string;
  onReadAgain: () => void;
};

/** An existing user (USR-49). */
export function UserRecord({ id, onReadAgain, ...props }: UserRecordProps) {
  const { record: user, failure } = useRecord(getUser, id);

  const nameTab = useEffectEvent(props.onTabNameChange);
  useEffect(() => nameTab(user?.displayName), [user?.displayName]);

  return (
    <>
      <PageTitle>{user?.displayName ?? "Usuário"}</PageTitle>
      {user ? (
        <RecordForm {...props} record={user} />
      ) : (
        <RecordNotRead
          failure={failure}
          onReadAgain={onReadAgain}
          onBack={() => props.onNavigate({ kind: "list" })}
        />
      )}
    </>
  );
}
