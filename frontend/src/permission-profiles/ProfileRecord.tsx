import { useEffect, useEffectEvent, useState } from "react";
import { canEdit } from "../common/access";
import { Authorship } from "../common/Authorship";
import { Notice } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import type { ScreenProps } from "../common/screen";
import { ProfileForm } from "./ProfileForm";
import { ProfileNotRead } from "./ProfileNotRead";
import { deleteProfile, updateProfile } from "./profilesApi";
import { useProfile } from "./useProfile";

const systemMessage =
  "O perfil Gerenciador é do sistema e não pode ser alterado nem excluído.";

const readerNotice =
  "Você pode consultar este cadastro, mas não alterar. Para mudar alguma informação, fale com quem tem acesso de Editor nesta tela.";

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
  onNavigate,
  onSaved,
  onFormStateChange,
  onTabNameChange,
  onReadAgain,
}: ProfileRecordProps) {
  const [openedLevel] = useState(level);
  const { profile, failure } = useProfile(id);
  const isEditor = canEdit(openedLevel);
  const isSystem = profile?.isSystem ?? false;
  const canChange = isEditor && !isSystem;
  const canDelete = openedLevel === "gerenciador" && !isSystem;
  const back = () => onNavigate({ kind: "list" });

  const nameTab = useEffectEvent(onTabNameChange);
  useEffect(() => nameTab(profile?.name), [profile?.name]);

  return (
    <>
      <PageTitle>{profile?.name ?? "Perfil"}</PageTitle>
      {!profile ? (
        <ProfileNotRead
          failure={failure}
          onReadAgain={onReadAgain}
          onBack={back}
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
          <div className="profile-form stack">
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
              onBack={back}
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
