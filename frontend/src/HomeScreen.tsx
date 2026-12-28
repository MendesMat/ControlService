import { useState } from "react";
import { signOut } from "./auth/authApi";
import { ApiError } from "./common/ApiError";
import { Button } from "./common/Button";
import { errorMessage } from "./common/errorMessage";
import { Notice } from "./common/Notice";
import { PageTitle } from "./common/PageTitle";
import { TopBar } from "./common/TopBar";

function isSessionOver(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

type HomeScreenProps = { accessToken: string; onSignOut: () => void };

export function HomeScreen({ accessToken, onSignOut }: HomeScreenProps) {
  const [failure, setFailure] = useState("");
  const [isLeaving, setIsLeaving] = useState(false);

  async function leave() {
    setFailure("");
    setIsLeaving(true);
    try {
      await signOut(accessToken);
    } catch (error) {
      if (!isSessionOver(error)) {
        setIsLeaving(false);
        return setFailure(errorMessage(error));
      }
    }
    onSignOut();
  }

  return (
    <>
      <TopBar>
        <Button
          type="button"
          variant="secondary"
          busy={isLeaving}
          onClick={leave}
        >
          Sair
        </Button>
      </TopBar>
      <main className="page">
        {failure && <Notice tone="error" message={failure} />}
        <PageTitle>Control Service</PageTitle>
      </main>
    </>
  );
}
