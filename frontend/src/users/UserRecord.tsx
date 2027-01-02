import { useEffect, useEffectEvent, useState } from "react";
import { canEdit } from "../common/access";
import { Authorship } from "../common/Authorship";
import { Notice } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import { readerNotice } from "../common/readerNotice";
import { RecordNotRead } from "../common/RecordNotRead";
import type { ScreenProps } from "../common/screen";
import { useRecord } from "../common/useRecord";
import { UserForm } from "./UserForm";
import { getUser } from "./usersApi";

type UserRecordProps = ScreenProps & {
  id: string;
  onReadAgain: () => void;
};

const systemMessage =
  "O usuário Admin é do sistema e não pode ser alterado nem desativado.";

/** An existing user (USR-49). The level counts when it is opened (USR-51). */
export function UserRecord({ id, onReadAgain, ...props }: UserRecordProps) {
  const [openedLevel] = useState(props.level);
  const { record: user, failure } = useRecord(getUser, id);
  const canChange = canEdit(openedLevel) && !user?.isSystem;
  // PERM-11: only the Manager deactivates, reactivates and resets passwords.
  const canManage = openedLevel === "gerenciador" && !user?.isSystem;

  const nameTab = useEffectEvent(props.onTabNameChange);
  useEffect(() => nameTab(user?.displayName), [user?.displayName]);

  return (
    <>
      <PageTitle back={props.back}>{user?.displayName ?? "Usuário"}</PageTitle>
      {user ? (
        <>
          {!canChange && (
            <Notice
              tone="info"
              message={user.isSystem ? systemMessage : readerNotice}
            />
          )}
          <div className="record-form stack">
            <UserForm
              {...props}
              record={user}
              readOnly={!canChange}
              canManage={canManage}
              onReload={onReadAgain}
            />
            <Authorship {...user} />
          </div>
        </>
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
