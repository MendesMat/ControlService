import { useEffect, useState } from "react";
import { SignInScreen } from "./auth/SignInScreen";
import { ApiError } from "./common/ApiError";
import { errorMessage } from "./common/errorMessage";
import type { NoticeProps } from "./common/Notice";
import { PageTitle } from "./common/PageTitle";
import { renewSession } from "./common/session";
import { HomeScreen } from "./HomeScreen";

/** When the page opens, having no session is not a failure: the person may never have signed in. */
function openingNotice(error: unknown): NoticeProps | null {
  if (error instanceof ApiError && error.code === "session_expired") {
    return null;
  }
  return { tone: "error", message: errorMessage(error) };
}

export function App() {
  // The token lives only in memory: reloading the page asks for a new one with the cookie.
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [notice, setNotice] = useState<NoticeProps | null>(null);

  useEffect(() => {
    renewSession()
      .then((session) => setAccessToken(session.accessToken))
      .catch((error) => setNotice(openingNotice(error)))
      .finally(() => setIsChecking(false));
  }, []);

  function signedOut() {
    setAccessToken(null);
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

  if (accessToken === null) {
    return <SignInScreen initialNotice={notice} onSignIn={setAccessToken} />;
  }

  return <HomeScreen accessToken={accessToken} onSignOut={signedOut} />;
}
