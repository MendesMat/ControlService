import { ApiError } from "../common/ApiError";
import { Button } from "../common/Button";
import { errorMessage } from "../common/errorMessage";
import { signOut } from "./authApi";

function isSessionOver(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

type SignOutButtonProps = {
  /** While the screen waits for an answer, of this button or of another operation. */
  busy: boolean;
  onStart: () => void;
  onSignedOut: () => void;
  onFailure: (message: string) => void;
};

export function SignOutButton({
  busy,
  onStart,
  onSignedOut,
  onFailure,
}: SignOutButtonProps) {
  async function leave() {
    onStart();
    try {
      await signOut();
    } catch (error) {
      if (!isSessionOver(error)) return onFailure(errorMessage(error));
    }
    onSignedOut();
  }

  return (
    <Button type="button" variant="secondary" busy={busy} onClick={leave}>
      Sair
    </Button>
  );
}
