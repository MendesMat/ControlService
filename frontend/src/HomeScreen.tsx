import { useState } from "react";
import { SignOutButton } from "./auth/SignOutButton";
import { Notice, type NoticeProps } from "./common/Notice";
import { PageTitle } from "./common/PageTitle";
import { TopBar } from "./common/TopBar";

type HomeScreenProps = {
  arrivalNotice?: NoticeProps;
  onSignOut: () => void;
};

export function HomeScreen({ arrivalNotice, onSignOut }: HomeScreenProps) {
  const [failure, setFailure] = useState("");
  const [isWaiting, setIsWaiting] = useState(false);

  function startWaiting() {
    setFailure("");
    setIsWaiting(true);
  }

  function fail(message: string) {
    setIsWaiting(false);
    setFailure(message);
  }

  return (
    <>
      <TopBar>
        <SignOutButton
          busy={isWaiting}
          onStart={startWaiting}
          onSignedOut={onSignOut}
          onFailure={fail}
        />
      </TopBar>
      <main className="page">
        {arrivalNotice && <Notice {...arrivalNotice} />}
        {failure && <Notice tone="error" message={failure} />}
        <PageTitle>Control Service</PageTitle>
      </main>
    </>
  );
}
