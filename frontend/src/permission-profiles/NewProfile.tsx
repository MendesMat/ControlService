import { useState } from "react";
import { canEdit } from "../common/access";
import { FormRefused } from "../common/FormRefused";
import { PageTitle } from "../common/PageTitle";
import type { ScreenProps } from "../common/screen";
import { ProfileForm } from "./ProfileForm";
import { RecordNotRead } from "../common/RecordNotRead";
import { createProfile, getProfile, type ProfileData } from "./profilesApi";
import { ReadAgain } from "../common/ReadAgain";
import { useRecord } from "../common/useRecord";

type NewProfileProps = ScreenProps & {
  /** The profile being duplicated (PERM-19). */
  copyOf?: string;
};

/**
 * The level counts when the form opens: whoever loses it afterwards keeps what was typed, and
 * the server refuses the save (PERM-14, PERM-26).
 */
export function NewProfile(props: NewProfileProps) {
  const [isAllowed] = useState(() => canEdit(props.level));
  const { copyOf, onNavigate, back } = props;

  if (!isAllowed) {
    return (
      <FormRefused
        title="Novo perfil"
        back={back}
        onBack={() => onNavigate({ kind: "list" })}
      />
    );
  }

  return (
    <>
      <PageTitle back={back}>Novo perfil</PageTitle>
      <p className="lead">
        Dê um nome ao perfil e escolha o nível de acesso de cada tela.
      </p>
      {copyOf === undefined ? (
        <NewProfileForm {...props} />
      ) : (
        <ReadAgain>
          {(readAgain) => (
            <CopyForm {...props} id={copyOf} onReadAgain={readAgain} />
          )}
        </ReadAgain>
      )}
    </>
  );
}

function NewProfileForm({
  initial,
  areas,
  isActive,
  onNavigate,
  onSaved,
  onFormStateChange,
}: NewProfileProps & { initial?: ProfileData }) {
  return (
    <ProfileForm
      areas={areas}
      isActive={isActive}
      initial={initial}
      save={createProfile}
      onBack={() => onNavigate({ kind: "list" })}
      onSaved={onSaved}
      onStateChange={onFormStateChange}
    />
  );
}

/** The form of a new record, filled with what is stored in the profile being duplicated. */
function CopyForm({
  id,
  onReadAgain,
  ...props
}: NewProfileProps & { id: string; onReadAgain: () => void }) {
  const { record: profile, failure } = useRecord(getProfile, id);

  if (!profile) {
    return (
      <RecordNotRead
        failure={failure}
        onReadAgain={onReadAgain}
        onBack={() => props.onNavigate({ kind: "list" })}
      />
    );
  }

  return (
    <NewProfileForm
      {...props}
      initial={{ ...profile, name: `Cópia de ${profile.name}` }}
    />
  );
}
