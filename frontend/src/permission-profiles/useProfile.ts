import { useEffect, useState } from "react";
import { getProfile, type Profile } from "./profilesApi";

/** The stored profile, read once: an open form is never read again by itself (NAV-09). */
export function useProfile(id: string) {
  const [read, setRead] = useState<{ profile?: Profile; failure?: unknown }>(
    {},
  );

  useEffect(() => {
    let isWanted = true;
    getProfile(id)
      .then((profile) => isWanted && setRead({ profile }))
      .catch((failure) => isWanted && setRead({ failure }));
    return () => {
      isWanted = false;
    };
  }, [id]);

  return read;
}
