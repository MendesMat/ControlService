import { useEffect, useState } from "react";
import { PageTitle } from "../common/PageTitle";
import { listProfiles, type ProfileSummary } from "./profilesApi";
import "./permission-profiles.css";

export function ProfileList() {
  const [profiles, setProfiles] = useState<ProfileSummary[] | null>(null);

  useEffect(() => {
    listProfiles().then(setProfiles);
  }, []);

  return (
    <>
      <PageTitle>Permissões</PageTitle>
      <p className="lead">
        Perfis definem o que cada pessoa pode fazer em cada tela. Depois de criar
        um perfil, escolha quem o usa na tela Usuários.
      </p>
      {profiles && <ProfileTable profiles={profiles} />}
    </>
  );
}

function ProfileTable({ profiles }: { profiles: ProfileSummary[] }) {
  return (
    <div className="card">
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
