import type { ComponentProps, MouseEvent } from "react";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "danger";
  busy?: boolean;
};

export function Button({
  variant = "primary",
  busy = false,
  onClick,
  ...buttonProps
}: ButtonProps) {
  // `disabled` would take the keyboard focus away from the button.
  function click(event: MouseEvent<HTMLButtonElement>) {
    if (busy) return event.preventDefault();
    onClick?.(event);
  }

  return (
    <button
      className={`button button-${variant}`}
      aria-disabled={busy || undefined}
      onClick={click}
      {...buttonProps}
    />
  );
}
