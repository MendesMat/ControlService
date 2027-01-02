import { Button } from "../common/Button";
import type { useStatusChange } from "./statusChange";

type AccountActionsProps = {
  busy: boolean;
  onResetPassword: () => void;
  statusChange: ReturnType<typeof useStatusChange>;
};

/** What only the Manager does with the account of an open record (PERM-11). */
export function AccountActions({
  busy,
  onResetPassword,
  statusChange,
}: AccountActionsProps) {
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        busy={busy}
        onClick={onResetPassword}
      >
        Redefinir senha
      </Button>
      {statusChange && (
        <Button
          type="button"
          variant={statusChange.variant}
          busy={busy}
          onClick={statusChange.choose}
        >
          {statusChange.buttonLabel}
        </Button>
      )}
    </>
  );
}
