import { useEffect, useState } from "react";
import { canEdit } from "../common/access";
import { Button } from "../common/Button";
import { errorMessage } from "../common/errorMessage";
import { Notice } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import type { ScreenProps } from "../common/screen";
import { listProfiles, type ProfileSummary } from "./profilesApi";
import "./permission-profiles.css";

export function ProfileList({ level, isActive, onNew }: ScreenProps) {
  const [profiles, setProfiles] = useState<ProfileSummary[] | null>(null);

  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);

  // NAV-09: read again each time the person returns to the tab.
  useEffect(() => {
    if (!isActive) return;

    // An answer to a reading that is no longer the latest is discarded.
    let isWanted = true;
    listProfiles()
      .then((read) => {
        if (!isWanted) return;
        setProfiles(read);
        setFailure("");
      })
      .catch((error) => isWanted && setFailure(errorMessage(error)));
    return () => {
      isWanted = false;
    };
  }, [isActive, attempt]);

  function tryAgain() {
    setFailure("");
    setAttempt((current) => current + 1);
  }

  return (
    <>
      <PageTitle>Permissões</PageTitle>
      <p className="lead">
        Perfis definem o que cada pessoa pode fazer em cada tela. Depois de
        criar um perfil, escolha quem o usa na tela Usuários.
      </p>
      {canEdit(level) && (
        <div className="list-actions actions">
          <Button type="button" onClick={onNew}>
            Novo perfil
          </Button>
        </div>
      )}
      {failure && (
        <>
          <Notice tone="error" message={failure} />
          <div className="actions">
            <Button type="button" onClick={tryAgain}>
              Tentar de novo
            </Button>
          </div>
        </>
      )}
      {profiles && <ProfileTable profiles={profiles} />}
      {!profiles && !failure && <p className="loading">Carregando…</p>}
    </>
  );
}

function ProfileTable({ profiles }: { profiles: ProfileSummary[] }) {
  return (
    <div className="card profile-list">
      <table className="profile-table">
        <thead>
          <tr>
            <th scope="col">Perfil</th>
            <th scope="col">Usuários</th>
            <th scope="col">Telas liberadas</th>
          </tr>
        </thead>
        <tbody>
          {profiles.map((profile) => (
            <tr key={profile.id}>
              <td>
                <strong className="profile-name">{profile.name}</strong>
                {profile.isSystem && <span className="tag">Sistema</span>}
                <p className="profile-description">
                  {profile.description || "Sem descrição."}
                </p>
              </td>
              <td>
                {profile.userCount === 1
                  ? "1 usuário"
                  : `${profile.userCount} usuários`}
              </td>
              <td>
                {profile.grantedCount} de {profile.screenCount}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
