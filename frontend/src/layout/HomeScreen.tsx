import { useState } from "react";
import { SignOutButton } from "../auth/SignOutButton";
import { Button } from "../common/Button";
import { Notice, type NoticeProps } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import { useMenuData } from "./useMenuData";
import { Workspace } from "./Workspace";

type HomeScreenProps = {
  arrivalNotice?: NoticeProps;
  onSignOut: () => void;
};

export function HomeScreen({ arrivalNotice, onSignOut }: HomeScreenProps) {
  const [failure, setFailure] = useState("");
  const [isWaiting, setIsWaiting] = useState(false);

  const { menu, failure: loadFailure, tryAgain } = useMenuData();
  function startWaiting() {
    setFailure("");
    setIsWaiting(true);
  }

  function fail(message: string) {
    setIsWaiting(false);
    setFailure(message);
  }

  const signOutButton = (
    <SignOutButton
      busy={isWaiting}
      onStart={startWaiting}
      onSignedOut={onSignOut}
      onFailure={fail}
    />
  );

  if (!menu) {
    return (
      <main className="page">
        {failure && <Notice tone="error" message={failure} />}
        <PageTitle>Control Service</PageTitle>
        {loadFailure ? (
          <>
            <Notice tone="error" message={loadFailure} />
            <div className="actions">
              <Button type="button" onClick={tryAgain}>
                Tentar de novo
              </Button>
              {signOutButton}
            </div>
          </>
        ) : (
          <p>Carregando…</p>
        )}
      </main>
    );
  }

  return (
    <Workspace
      menu={menu}
      arrivalNotice={arrivalNotice}
      failure={failure}
      signOutButton={signOutButton}
    />
  );
}
