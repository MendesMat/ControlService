import { type ReactNode, useId, useRef } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

type ConfirmDialogProps = {
  title: string;
  children: ReactNode;
  keepLabel: string;
  onKeep: () => void;
  /** Without them there is nothing to lose: the dialog only tells, with one button. */
  discardLabel?: string;
  onDiscard?: () => void;
  /** `primary` for a confirmation that loses nothing. */
  discardVariant?: "primary" | "danger";
};

/** Asks before losing what was typed, with the focus on the button that loses nothing. */
export function ConfirmDialog({
  title,
  children,
  keepLabel,
  discardLabel,
  onKeep,
  onDiscard,
  discardVariant = "danger",
}: ConfirmDialogProps) {
  const textId = useId();
  const keep = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      title={title}
      describedBy={textId}
      initialFocus={keep}
      onClose={onKeep}
    >
      <p id={textId}>{children}</p>
      <div className="actions">
        <Button type="button" variant="secondary" ref={keep} onClick={onKeep}>
          {keepLabel}
        </Button>
        {discardLabel && (
          <Button type="button" variant={discardVariant} onClick={onDiscard}>
            {discardLabel}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
