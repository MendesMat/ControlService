import { useEffect, useEffectEvent, useRef } from "react";
import { suggestLogin } from "./usersApi";

/** How long after the last key in the name the suggestion is asked for. */
const suggestionDelay = 300;

/**
 * Suggests a login for the full name (USR-14, USR-46). Returns what to call with what the person
 * types as login: while there is something there, nothing is suggested.
 */
export function useLoginSuggestion(
  fullName: string,
  onSuggested: (login: string) => void,
) {
  const suggest = useEffectEvent(onSuggested);
  const hasOwnLogin = useRef(false);
  /** The only request whose answer still counts. */
  const wanted = useRef<symbol | null>(null);

  useEffect(() => {
    if (!fullName.trim()) return;
    const request = Symbol();
    wanted.current = request;
    const isWanted = () => wanted.current === request;

    const wait = setTimeout(() => {
      if (!isWanted() || hasOwnLogin.current) return;
      // A failure says nothing: the person types the login.
      suggestLogin(fullName).then(
        ({ login }) => isWanted() && suggest(login),
        () => {},
      );
    }, suggestionDelay);
    return () => {
      clearTimeout(wait);
      wanted.current = null;
    };
  }, [fullName]);

  return (typed: string) => {
    hasOwnLogin.current = typed !== "";
    wanted.current = null;
  };
}
