import { useEffect, useState } from "react";

/**
 * A stored record, read once: an open form is never read again by itself (NAV-09). `read` has to
 * be the same function on every render.
 */
export function useRecord<T>(read: (id: string) => Promise<T>, id: string) {
  const [result, setResult] = useState<{ record?: T; failure?: unknown }>({});

  useEffect(() => {
    let isWanted = true;
    read(id)
      .then((record) => isWanted && setResult({ record }))
      .catch((failure) => isWanted && setResult({ failure }));
    return () => {
      isWanted = false;
    };
  }, [read, id]);

  return result;
}
