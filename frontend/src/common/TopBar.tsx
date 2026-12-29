import type { ReactNode } from "react";

type TopBarProps = { start?: ReactNode; children: ReactNode };

export function TopBar({ start, children }: TopBarProps) {
  return (
    <header className="topbar">
      {start}
      <span className="topbar-name">Control Service</span>
      {children}
    </header>
  );
}
