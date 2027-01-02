import {
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
} from "react";

type DialogProps = {
  title: string;
  /** The id of the text that explains the window, which is read with its title. */
  describedBy: string;
  /** What takes the focus when the window opens. */
  initialFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
};

/**
 * A window over the page. The `<dialog>` of the browser keeps the focus inside, blocks what is
 * behind and closes with Esc (decision 39).
 */
export function Dialog({
  title,
  describedBy,
  initialFocus,
  onClose,
  children,
}: DialogProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const opened = dialog.current!;
    opened.showModal();
    initialFocus.current!.focus();
    // Closing gives the focus back to where it was.
    return () => opened.close();
  }, [initialFocus]);

  return (
    <dialog
      className="dialog"
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      // Esc closes it by itself. The event of a `close` that was already undone is ignored, such
      // as the one of the effect running twice in development.
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
    >
      <h2 className="dialog-title" id={titleId}>
        {title}
      </h2>
      {children}
    </dialog>
  );
}
