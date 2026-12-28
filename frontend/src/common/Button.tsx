import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary";
};

export function Button({ variant = "primary", ...buttonProps }: ButtonProps) {
  return <button className={`button button-${variant}`} {...buttonProps} />;
}
