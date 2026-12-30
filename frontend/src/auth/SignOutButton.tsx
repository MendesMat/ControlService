import { useState } from "react";
import { ApiError } from "../common/ApiError";
import { Button } from "../common/Button";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { errorMessage } from "../common/errorMessage";
import type { FormState } from "../common/screen";
import { signOut } from "./authApi";

function isSessionOver(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

type SignOutButtonProps = {
  /** While the screen waits for an answer, of this button or of another operation. */
  busy: boolean;
  /** The forms of every tab together; the password screen has none. */
  forms?: FormState;
  onStart: () => void;
  onSignedOut: () => void;
  onFailure: (message: string) => void;
};

export function SignOutButton({
  busy,
  forms = "clean",
  onStart,
  onSignedOut,
  onFailure,
}: SignOutButtonProps) {
  const [isAsking, setIsAsking] = useState(false);

  async function leave() {
    onStart();
    try {
      await signOut();
    } catch (error) {
      if (!isSessionOver(error)) return onFailure(errorMessage(error));
    }
    onSignedOut();
  }

  /** AUTH-38: asks before calling the API. */
  function choose() {
    if (forms === "dirty") return setIsAsking(true);
    leave();
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        // Leaving while a record is saved would hide whether it was stored (NAV-19).
        busy={busy || forms === "saving"}
        onClick={choose}
      >
        Sair
      </Button>
      {isAsking && (
        <ConfirmDialog
          title="Sair com alterações não salvas?"
          keepLabel="Continuar aqui"
          discardLabel="Sair sem salvar"
          onKeep={() => setIsAsking(false)}
          onDiscard={() => {
            setIsAsking(false);
            leave();
          }}
        >
          Algumas abas têm alterações que ainda não foram salvas. Se você sair
          agora, elas serão perdidas.
        </ConfirmDialog>
      )}
    </>
  );
}
