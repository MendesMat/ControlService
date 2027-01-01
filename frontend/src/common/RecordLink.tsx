import type { MouseEvent, ReactNode } from "react";
import { middleButton } from "./middleButton";
import { addressOf, type ScreenProps } from "./screen";

type RecordLinkProps = Pick<
  ScreenProps,
  "screenKey" | "onNavigate" | "onOpenTab"
> & {
  id: string;
  className?: string;
  children: ReactNode;
};

/** The name of a row of a list, which opens the record and covers the whole row (NAV-04). */
export function RecordLink({
  id,
  className = "",
  screenKey,
  onNavigate,
  onOpenTab,
  children,
}: RecordLinkProps) {
  const view = { kind: "record", id } as const;

  /** The address of a link would open another tab of the system, so the tab navigates. */
  function follow(event: MouseEvent) {
    event.preventDefault();
    // NAV-04: with these keys, as in a browser, it is one more tab.
    if (event.ctrlKey || event.metaKey || event.shiftKey)
      return onOpenTab(view);
    onNavigate(view);
  }

  return (
    <a
      className={`record-link ${className}`}
      href={addressOf(screenKey, view)}
      onClick={follow}
      {...middleButton(() => onOpenTab(view))}
    >
      {children}
    </a>
  );
}
