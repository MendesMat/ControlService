import { useEffect, useEffectEvent, useState } from "react";
import { canEdit } from "../common/access";
import { Authorship } from "../common/Authorship";
import { isNotFound } from "../common/ApiError";
import { Button } from "../common/Button";
import { errorMessage } from "../common/errorMessage";
import { Notice } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import type { ScreenProps } from "../common/screen";
import { ProfileForm } from "./ProfileForm";
import { ProfileFormRefused } from "./ProfileFormRefused";
import { ProfileList } from "./ProfileList";
import {
  createProfile,
  getProfile,
  type Profile,
  updateProfile,
} from "./profilesApi";

const systemMessage =
  "O perfil Gerenciador é do sistema e não pode ser alterado nem excluído.";

const readerNotice =
  "Você pode consultar este cadastro, mas não alterar. Para mudar alguma informação, fale com quem tem acesso de Editor nesta tela.";

export function PermissionProfilesScreen(props: ScreenProps) {
  const { view } = props;
  if (view.kind === "list") return <ProfileList {...props} />;
  if (view.kind === "new") return <NewProfile {...props} />;
  return <RereadableProfile {...props} id={view.id} />;
}

/**
 * The level counts when the form opens: whoever loses it afterwards keeps what was typed, and
 * the server refuses the save (PERM-14, PERM-26).
 */
function NewProfile({
  level,
  areas,
  onNavigate,
  onSaved,
  onFormStateChange,
}: ScreenProps) {
  const [isAllowed] = useState(() => canEdit(level));
  const back = () => onNavigate({ kind: "list" });

  if (!isAllowed) return <ProfileFormRefused onBack={back} />;

  return (
    <>
      <PageTitle>Novo perfil</PageTitle>
      <p className="lead">
        Dê um nome ao perfil e escolha o nível de acesso de cada tela.
      </p>
      <ProfileForm
        areas={areas}
        save={createProfile}
        onBack={back}
        onSaved={onSaved}
        onStateChange={onFormStateChange}
      />
    </>
  );
}

/** Reading again starts the record over, as if it had just been opened. */
function RereadableProfile(props: ScreenProps & { id: string }) {
  const [reading, setReading] = useState(0);

  return (
    <ExistingProfile
      key={reading}
      {...props}
      onReadAgain={() => setReading((current) => current + 1)}
    />
  );
}

/** As in a new record, the level counts when the profile is opened (PERM-33). */
function ExistingProfile({
  id,
  level,
  areas,
  onNavigate,
  onSaved,
  onFormStateChange,
  onTabNameChange,
  onReadAgain,
}: ScreenProps & { id: string; onReadAgain: () => void }) {
  const [openedLevel] = useState(level);
  const isEditor = canEdit(openedLevel);
  const { profile, failure } = useProfile(id);
  const isSystem = profile?.isSystem ?? false;
  const canChange = isEditor && !isSystem;

  const nameTab = useEffectEvent(onTabNameChange);
  useEffect(() => nameTab(profile?.name), [profile?.name]);

  return (
    <>
      <PageTitle>{profile?.name ?? "Perfil"}</PageTitle>
      {profile &&
        (canChange ? (
          <p className="lead">
            As mudanças valem para todas as pessoas que usam este perfil.
          </p>
        ) : (
          <Notice
            tone="info"
            message={isSystem ? systemMessage : readerNotice}
          />
        ))}
      {!profile && !failure && <p className="loading">Carregando…</p>}
      {failure !== undefined && (
        <>
          <Notice tone="error" message={errorMessage(failure)} />
          <div className="actions">
            {!isNotFound(failure) && (
              <Button type="button" onClick={onReadAgain}>
                Tentar de novo
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate({ kind: "list" })}
            >
              Voltar para a lista
            </Button>
          </div>
        </>
      )}
      {profile && (
        <div className="profile-form stack">
          <ProfileForm
            areas={areas}
            initial={profile}
            save={(data) => updateProfile(id, data, profile.version)}
          onReload={onReadAgain}
            readOnly={!canChange}
            onDuplicate={isEditor ? () => {} : undefined}
            onDelete={
              openedLevel === "gerenciador" && !isSystem ? () => {} : undefined
            }
            onBack={() => onNavigate({ kind: "list" })}
            onSaved={onSaved}
            onStateChange={onFormStateChange}
          />
          <Authorship {...profile} />
        </div>
      )}
    </>
  );
}

/** The stored profile, read once: an open form is never read again by itself (NAV-09). */
function useProfile(id: string) {
  const [read, setRead] = useState<{ profile?: Profile; failure?: unknown }>(
    {},
  );

  useEffect(() => {
    let isWanted = true;
    getProfile(id)
      .then((profile) => isWanted && setRead({ profile }))
      .catch((failure) => isWanted && setRead({ failure }));
    return () => {
      isWanted = false;
    };
  }, [id]);

  return read;
}
