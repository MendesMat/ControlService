import { useState } from "react";
import { SignOutButton } from "./auth/SignOutButton";
import { Notice } from "./common/Notice";
import { PageTitle } from "./common/PageTitle";
import { TopBar } from "./common/TopBar";

type HomeScreenProps = { welcome?: string; onSignOut: () => void };

export function HomeScreen({ welcome, onSignOut }: HomeScreenProps) {
  const [failure, setFailure] = useState("");

  return (
    <>
      <TopBar>
        <SignOutButton onSignedOut={onSignOut} onFailure={setFailure} />
      </TopBar>
      <main className="page">
        {welcome && <Notice tone="info" message={welcome} />}
        {failure && <Notice tone="error" message={failure} />}
        <PageTitle>Control Service</PageTitle>
      </main>
    </>
  );
}
