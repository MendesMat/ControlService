import { useEffect, useState } from "react";
import { NewPasswordScreen } from "./auth/NewPasswordScreen";
import { SignInScreen } from "./auth/SignInScreen";
import { ApiError } from "./common/ApiError";
import { errorMessage } from "./common/errorMessage";
import type { NoticeProps } from "./common/Notice";
import { PageTitle } from "./common/PageTitle";
import {
  forgetSession,
  onSessionOver,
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

type Account = Pick<Session, "mustChangePassword"> & { welcome?: string };

export function App() {
  // What the screen needs to know about the session; the token stays in `common/session`.
  const [account, setAccount] = useState<Account | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [notice, setNotice] = useState<NoticeProps | null>(null);

  useEffect(() => {
    onSessionOver((message) => leave({ tone: "error", message }));
    renewSession()
      .then(enter)
      .catch((error) => setNotice(openingNotice(error)))
      .finally(() => setIsChecking(false));
  }, []);

  /** An answer without a body fails here, inside the screen that asked for it. */
  function enter({ mustChangePassword }: Session) {
    setAccount({ mustChangePassword });
  }

  function signedIn(session: Session) {
    startSession(session);
    enter(session);
  }

  function passwordChanged(session: Session) {
    startSession(session);
    setAccount({
      mustChangePassword: false,
      welcome: "Senha criada. Tudo pronto para começar.",
    });
  }

  /** Back to the sign-in screen, which says why. */
  function leave(why: NoticeProps) {
    forgetSession();
    setAccount(null);
    setNotice(why);
  }

  function signedOut() {
    leave({ tone: "info", message: "Você saiu do sistema." });
  }

  if (isChecking) {
    return (
      <main className="page">
        <PageTitle>Control Service</PageTitle>
        <p>Carregando…</p>
      </main>
    );
  }

  if (account === null) {
    return <SignInScreen initialNotice={notice} onSignIn={signedIn} />;
  }

  if (account.mustChangePassword) {
    return (
      <NewPasswordScreen
        onPasswordChanged={passwordChanged}
        onSignOut={signedOut}
      />
    );
  }

  return <HomeScreen welcome={account.welcome} onSignOut={signedOut} />;
}
