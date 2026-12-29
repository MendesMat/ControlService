import { useEffect, useState } from "react";
import { SignInScreen } from "./auth/SignInScreen";
import { ApiError } from "./common/ApiError";
import { errorMessage } from "./common/errorMessage";
import type { NoticeProps } from "./common/Notice";
import { PageTitle } from "./common/PageTitle";
import {
  forgetSession,
  renewSession,
  type Session,
  startSession,
} from "./common/session";
import { HomeScreen } from "./HomeScreen";

/** When the page opens, having no session is not a failure: the person may never have signed in. */
function openingNotice(error: unknown): NoticeProps | null {
  if (error instanceof ApiError && error.code === "session_expired") {
    return null;
  }
  return { tone: "error", message: errorMessage(error) };
}

export function App() {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [notice, setNotice] = useState<NoticeProps | null>(null);

  useEffect(() => {
    renewSession()
      .then(() => setIsSignedIn(true))
      .catch((error) => setNotice(openingNotice(error)))
      .finally(() => setIsChecking(false));
  }, []);

  function signedIn(session: Session) {
    startSession(session);
    // Reads the token here, so that an answer without it fails inside the sign-in screen.
    setIsSignedIn(Boolean(session.accessToken));
  }

  function signedOut() {
    forgetSession();
    setIsSignedIn(false);
    setNotice({ tone: "info", message: "Você saiu do sistema." });
  }

  if (isChecking) {
    return (
      <main className="page">
        <PageTitle>Control Service</PageTitle>
        <p>Carregando…</p>
      </main>
    );
  }

  if (!isSignedIn) {
    return <SignInScreen initialNotice={notice} onSignIn={signedIn} />;
  }

  return <HomeScreen onSignOut={signedOut} />;
}
