import { useEffect, useLayoutEffect, useState } from "react";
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
import { HomeScreen } from "./layout/HomeScreen";
import { showAddress } from "./layout/routes";
import { applyTheme, chosenTheme } from "./layout/theme";

/** When the page opens, having no session is not a failure: the person may never have signed in. */
function openingNotice(error: unknown): NoticeProps | null {
  if (error instanceof ApiError && error.code === "session_expired") {
    return null;
  }
  return { tone: "error", message: errorMessage(error) };
}

type Account = Pick<Session, "mustChangePassword"> & {
  arrivalNotice?: NoticeProps;
};

export function App() {
  // What the screen needs to know about the session; the token stays in `common/session`.
  const [account, setAccount] = useState<Account | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [notice, setNotice] = useState<NoticeProps | null>(null);

  // Before the first paint, so the chosen theme also applies to the sign-in screen (NAV-16).
  useLayoutEffect(() => applyTheme(chosenTheme()), []);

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
    enterAfterChange({
      tone: "info",
      message: "Senha criada. Tudo pronto para começar.",
    });
  }

  function enterAfterChange(arrivalNotice: NoticeProps) {
    setAccount({ mustChangePassword: false, arrivalNotice });
  }

  /** What was typed here was not saved, so the person reads why, as an error. */
  function passwordAlreadyChanged(message: string) {
    enterAfterChange({ tone: "error", message });
  }

  /** Back to the sign-in screen, which says why. */
  function leave(why: NoticeProps) {
    forgetSession();
    setAccount(null);
    setNotice(why);
  }

  function signedOut() {
    // Who signs in next does not land on the screen of who left (NAV-13).
    showAddress();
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
        onPasswordAlreadyChanged={passwordAlreadyChanged}
        onSignOut={signedOut}
      />
    );
  }

  return (
    <HomeScreen arrivalNotice={account.arrivalNotice} onSignOut={signedOut} />
  );
}
