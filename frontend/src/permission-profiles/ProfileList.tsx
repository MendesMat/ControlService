import type { MouseEvent } from "react";
import { canEdit } from "../common/access";
import { Button } from "../common/Button";
import { ListReading } from "../common/ListReading";
import { PageTitle } from "../common/PageTitle";
import { SystemTag } from "../common/SystemTag";
import { addressOf, type ScreenProps, type View } from "../common/screen";
import { useList } from "../common/useList";
import { listProfiles, type ProfileSummary } from "./profilesApi";
import "../common/list-table.css";
import "./permission-profiles.css";

export function ProfileList({
  level,
  isActive,
  screenKey,
  onNavigate,
  onOpenTab,
}: ScreenProps) {
  const { list: profiles, failure, tryAgain } = useList(listProfiles, isActive);

  return (
    <>
      <PageTitle>Permissões</PageTitle>
      <p className="lead">
        Perfis definem o que cada pessoa pode fazer em cada tela. Depois de
        criar um perfil, escolha quem o usa na tela Usuários.
      </p>
      {canEdit(level) && (
        <div className="list-actions actions">
          <Button type="button" onClick={() => onNavigate({ kind: "new" })}>
            Novo perfil
          </Button>
        </div>
      )}
      <ListReading
        failure={failure}
        hasList={profiles !== null}
        onTryAgain={tryAgain}
      />
      {profiles && (
        <ProfileTable
          profiles={profiles}
          screenKey={screenKey}
          onNavigate={onNavigate}
          onOpenTab={onOpenTab}
        />
      )}
    </>
  );
}

type ProfileTableProps = Pick<
  ScreenProps,
  "screenKey" | "onNavigate" | "onOpenTab"
> & {
  profiles: ProfileSummary[];
};

function ProfileTable({
  profiles,
  screenKey,
  onNavigate,
  onOpenTab,
}: ProfileTableProps) {
  /** The address of a link would open another tab of the system, so the tab navigates. */
  function follow(event: MouseEvent, view: View) {
    event.preventDefault();
    // NAV-04: with these keys, as in a browser, it is one more tab.
    if (event.ctrlKey || event.metaKey || event.shiftKey)
      return onOpenTab(view);
    onNavigate(view);
  }

  /** The middle button opens one more tab, and does not start the scrolling of Windows. */
  function middleButton(view: View) {
    const isMiddle = (event: MouseEvent) => event.button === 1;

    return {
      onMouseDown: (event: MouseEvent) =>
        isMiddle(event) && event.preventDefault(),
      onAuxClick: (event: MouseEvent) => {
        if (!isMiddle(event)) return;
        event.preventDefault();
        onOpenTab(view);
      },
    };
  }

  return (
    <div className="card list-card">
      <table className="list-table profile-table">
        <thead>
          <tr>
            <th scope="col">Perfil</th>
            <th scope="col">Usuários</th>
            <th scope="col">Telas liberadas</th>
          </tr>
        </thead>
        <tbody>
          {profiles.map(({ id, ...profile }) => (
            <tr key={id}>
              <td>
                <strong>
                  <a
                    className="profile-name"
                    href={addressOf(screenKey, { kind: "record", id })}
                    onClick={(event) => follow(event, { kind: "record", id })}
                    {...middleButton({ kind: "record", id })}
                  >
                    {profile.name}
                  </a>
                </strong>{" "}
                {profile.isSystem && <SystemTag />}
                <p className="list-secondary">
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
