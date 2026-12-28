import { useState } from "react";
import { SignInScreen } from "./auth/SignInScreen";
import { HomeScreen } from "./HomeScreen";

export function App() {
  // The token lives only in memory: reloading the page drops it.
  const [accessToken, setAccessToken] = useState<string | null>(null);

  if (accessToken === null) return <SignInScreen onSignIn={setAccessToken} />;

  return <HomeScreen />;
}
