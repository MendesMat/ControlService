import type { ReactNode } from "react";

export function TopBar({ children }: { children: ReactNode }) {
  return (
    <header className="topbar">
      <span className="topbar-name">Control Service</span>
      {children}
    </header>
  );
}
