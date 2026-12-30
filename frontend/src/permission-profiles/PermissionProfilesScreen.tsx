import { useEffect, useEffectEvent, useState } from "react";
import { canEdit } from "../common/access";
import { PageTitle } from "../common/PageTitle";
import type { ScreenProps } from "../common/screen";
import { ProfileForm } from "./ProfileForm";
import { ProfileFormRefused } from "./ProfileFormRefused";
import { ProfileList } from "./ProfileList";
import { getProfile, type Profile } from "./profilesApi";

export function PermissionProfilesScreen(props: ScreenProps) {
  const { view } = props;
  if (view.kind === "list") return <ProfileList {...props} />;
  if (view.kind === "new") return <NewProfile {...props} />;
  return <ExistingProfile {...props} id={view.id} />;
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
        onBack={back}
        onSaved={onSaved}
        onStateChange={onFormStateChange}
      />
    </>
  );
}

function ExistingProfile({
  id,
  areas,
  onNavigate,
  onSaved,
  onFormStateChange,
  onTabNameChange,
}: ScreenProps & { id: string }) {
  const [profile, setProfile] = useState<Profile>();

  useEffect(() => {
    let isWanted = true;
    getProfile(id).then((read) => isWanted && setProfile(read));
    return () => {
      isWanted = false;
    };
  }, [id]);

  const nameTab = useEffectEvent(onTabNameChange);
  useEffect(() => nameTab(profile?.name), [profile?.name]);

  return (
    <>
      <PageTitle>{profile?.name ?? "Perfil"}</PageTitle>
      {profile && (
        <ProfileForm
          areas={areas}
          initial={profile}
          onBack={() => onNavigate({ kind: "list" })}
          onSaved={onSaved}
          onStateChange={onFormStateChange}
        />
      )}
    </>
  );
}
