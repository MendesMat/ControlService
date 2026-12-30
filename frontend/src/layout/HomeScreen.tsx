import { useState } from "react";
import { SignOutButton } from "../auth/SignOutButton";
import { Button } from "../common/Button";
import { Notice, type NoticeProps } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import type { FormState } from "../common/screen";
import { useMenuData } from "./useMenuData";
import { Workspace } from "./Workspace";

type HomeScreenProps = {
  arrivalNotice?: NoticeProps;
  onSignOut: () => void;
};

export function HomeScreen({ arrivalNotice, onSignOut }: HomeScreenProps) {
  const [arrival, setArrival] = useState(arrivalNotice);
  const [failure, setFailure] = useState("");
  const [isWaiting, setIsWaiting] = useState(false);

  const { menu, failure: loadFailure, tryAgain, refresh } = useMenuData();
  function startWaiting() {
    setFailure("");
    setIsWaiting(true);
  }

  function fail(message: string) {
    setIsWaiting(false);
    setFailure(message);
  }

  /** A notice is about what the person was seeing, so it goes when they move on. */
  function clearNotices() {
    setArrival(undefined);
    setFailure("");
  }

  const signOutButton = (forms?: FormState) => (
    <SignOutButton
      busy={isWaiting}
      forms={forms}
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
              {signOutButton()}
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
      arrivalNotice={arrival}
      failure={failure}
      onTabChange={clearNotices}
      onRecordSaved={refresh}
      renderSignOutButton={signOutButton}
    />
  );
}
