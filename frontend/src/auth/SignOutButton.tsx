import { useState } from "react";
import { ApiError } from "../common/ApiError";
import { Button } from "../common/Button";
import { errorMessage } from "../common/errorMessage";
import { signOut } from "./authApi";

function isSessionOver(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

type SignOutButtonProps = {
  onSignedOut: () => void;
  /** Receives the empty text when a new attempt starts. */
  onFailure: (message: string) => void;
};

export function SignOutButton({ onSignedOut, onFailure }: SignOutButtonProps) {
  const [isLeaving, setIsLeaving] = useState(false);

  async function leave() {
    onFailure("");
    setIsLeaving(true);
    try {
      await signOut();
    } catch (error) {
      if (!isSessionOver(error)) {
        setIsLeaving(false);
        return onFailure(errorMessage(error));
      }
    }
    onSignedOut();
  }

  return (
    <Button type="button" variant="secondary" busy={isLeaving} onClick={leave}>
      Sair
    </Button>
  );
}
