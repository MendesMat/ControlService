import { useEffect, useState } from "react";
import { isNotFound } from "../common/ApiError";
import { Button } from "../common/Button";
import { errorMessage } from "../common/errorMessage";
import { Notice } from "../common/Notice";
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

type ProfileNotReadProps = {
  /** Without it, the profile is still being read. */
  failure?: unknown;
  onReadAgain: () => void;
  onBack: () => void;
};

/** What shows in place of a profile that has not arrived. */
export function ProfileNotRead({
  failure,
  onReadAgain,
  onBack,
}: ProfileNotReadProps) {
  if (failure === undefined) return <p className="loading">Carregando…</p>;

  return (
    <>
      <Notice tone="error" message={errorMessage(failure)} />
      <div className="actions">
        {!isNotFound(failure) && (
          <Button type="button" onClick={onReadAgain}>
            Tentar de novo
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={onBack}>
          Voltar para a lista
        </Button>
      </div>
    </>
  );
}
