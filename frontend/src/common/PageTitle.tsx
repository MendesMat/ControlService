import { useEffect, useRef } from "react";

/** The screen's title. It takes the focus, so screen reader users hear that the screen changed. */
export function PageTitle({ children }: { children: string }) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <h1 className="page-title" ref={heading} tabIndex={-1}>
      {children}
    </h1>
  );
}
