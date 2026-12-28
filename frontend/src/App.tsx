import { useState } from "react";
import { SignInScreen } from "./auth/SignInScreen";
import { HomeScreen } from "./HomeScreen";

export function App() {
  // The token lives only in memory: reloading the page drops it.
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [farewell, setFarewell] = useState("");

  function signedOut() {
    setAccessToken(null);
    setFarewell("Você saiu do sistema.");
  }

  if (accessToken === null) {
    return <SignInScreen farewell={farewell} onSignIn={setAccessToken} />;
  }

  return <HomeScreen accessToken={accessToken} onSignOut={signedOut} />;
}
