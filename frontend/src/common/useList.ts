import { useEffect, useState } from "react";
import { errorMessage } from "./errorMessage";

/**
 * The reading of a list: read when its tab is shown, again on each return to it (NAV-09), and
 * again when `read` changes. The list stays until the new one arrives, or under the failure.
 */
export function useList<T>(read: () => Promise<T>, isActive: boolean) {
  const [list, setList] = useState<T | null>(null);
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isActive) return;

    // An answer to a reading that is no longer the latest is discarded.
    let isWanted = true;
    read()
      .then((answer) => {
        if (!isWanted) return;
        setList(answer);
        setFailure("");
      })
      .catch((error) => isWanted && setFailure(errorMessage(error)));
    return () => {
      isWanted = false;
    };
  }, [read, isActive, attempt]);

  function tryAgain() {
    setFailure("");
    setAttempt((current) => current + 1);
  }

  return { list, failure, tryAgain };
}
