import { useEffect, useState } from "react";
import { errorMessage } from "../common/errorMessage";
import { onForbidden } from "../common/session";
import { loadMenu, type MenuData } from "./menuApi";

/** Reads who is signed in and the screens of the menu (NAV-17). */
export function useMenuData() {
  const [menu, setMenu] = useState<MenuData | null>(null);
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // An answer that arrives after the screen has gone belongs to nobody anymore.
    let isWanted = true;
    loadMenu()
      .then((loaded) => isWanted && setMenu(loaded))
      .catch((error) => isWanted && setFailure(errorMessage(error)));
    return () => {
      isWanted = false;
    };
  }, [attempt]);

  /** Reads the menu again without taking the current one from the screen (PERM-14). */
  function refresh() {
    setAttempt((current) => current + 1);
  }

  useEffect(() => {
    onForbidden(refresh);
    return () => onForbidden(() => {});
  }, []);

  function tryAgain() {
    setFailure("");
    setAttempt((current) => current + 1);
  }

  return { menu, failure, tryAgain, refresh };
}
