import { useEffect, useEffectEvent, useState } from "react";
import { canEdit } from "../common/access";
import { Authorship } from "../common/Authorship";
import { Notice } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import { readerNotice } from "../common/readerNotice";
import type { ScreenProps } from "../common/screen";
import { ProfileForm } from "./ProfileForm";
import { RecordNotRead } from "../common/RecordNotRead";
import { deleteProfile, getProfile, updateProfile } from "./profilesApi";
import { useRecord } from "../common/useRecord";

const systemMessage =
  "O perfil Gerenciador é do sistema e não pode ser alterado nem excluído.";

type ProfileRecordProps = ScreenProps & {
  id: string;
  onReadAgain: () => void;
};

/** An existing profile. As in a new one, the level counts when it is opened (PERM-33). */
export function ProfileRecord({
  id,
  level,
  areas,
  isActive,
  back,
  onNavigate,
  onSaved,
  onFormStateChange,
  onTabNameChange,
  onReadAgain,
}: ProfileRecordProps) {
  const [openedLevel] = useState(level);
  const { record: profile, failure } = useRecord(getProfile, id);
  const isEditor = canEdit(openedLevel);
  const isSystem = profile?.isSystem ?? false;
  const canChange = isEditor && !isSystem;
  const canDelete = openedLevel === "gerenciador" && !isSystem;
  const toList = () => onNavigate({ kind: "list" });

  const nameTab = useEffectEvent(onTabNameChange);
  useEffect(() => nameTab(profile?.name), [profile?.name]);

  return (
    <>
      <PageTitle back={back}>{profile?.name ?? "Perfil"}</PageTitle>
      {!profile ? (
        <RecordNotRead
          failure={failure}
          onReadAgain={onReadAgain}
          onBack={toList}
        />
      ) : (
        <>
          {canChange ? (
            <p className="lead">
              As mudanças valem para todas as pessoas que usam este perfil.
            </p>
          ) : (
            <Notice
              tone="info"
              message={isSystem ? systemMessage : readerNotice}
            />
          )}
          <div className="record-form stack">
            <ProfileForm
              areas={areas}
              isActive={isActive}
              initial={profile}
              readOnly={!canChange}
              save={(data) => updateProfile(id, data, profile.version)}
              onReload={onReadAgain}
              onDuplicate={
                isEditor
                  ? () => onNavigate({ kind: "new", copyOf: id })
                  : undefined
              }
              remove={
                canDelete ? () => deleteProfile(id, profile.version) : undefined
              }
              onBack={toList}
              onSaved={onSaved}
              onStateChange={onFormStateChange}
            />
            <Authorship {...profile} />
          </div>
        </>
      )}
    </>
  );
}
