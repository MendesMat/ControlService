import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { Button } from "./Button";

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

/**
 * Asks before losing what was typed. The `<dialog>` of the browser keeps the focus inside, blocks
 * what is behind and closes with Esc (decision 39).
 */
export function ConfirmDialog({
  title,
  children,
  keepLabel,
  discardLabel,
  onKeep,
  onDiscard,
  discardVariant = "danger",
}: ConfirmDialogProps) {
  const titleId = useId();
  const textId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const opened = dialog.current!;
    opened.showModal();
    keep.current!.focus();
    // Closing gives the focus back to where it was.
    return () => opened.close();
  }, []);

  return (
    <dialog
      className="dialog"
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={textId}
      // Esc closes it by itself. The event of a `close` that was already undone is ignored, such
      // as the one of the effect running twice in development.
      onClose={(event) => {
        if (!event.currentTarget.open) onKeep();
      }}
    >
      <h2 className="dialog-title" id={titleId}>
        {title}
      </h2>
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
    </dialog>
  );
}
