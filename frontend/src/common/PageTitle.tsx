import { useLayoutEffect, useRef } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";
import type { Back } from "./screen";

/**
 * The screen's title. It takes the focus, so screen reader users hear that the screen changed.
 * The Back button of the tab, when there is one, comes before it (NAV-05).
 */
export function PageTitle({
  children,
  back,
}: {
  children: string;
  back?: Back;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="title-row">
      {back && <BackButton {...back} />}
      <h1 className="page-title" ref={heading} tabIndex={-1}>
        {children}
      </h1>
    </div>
  );
}

function BackButton({ destination, busy, onBack }: Back) {
  const label = `Voltar para ${destination}`;

  return (
    <Button
      type="button"
      variant="secondary"
      aria-label={label}
      title={label}
      busy={busy}
      onClick={onBack}
    >
      <Icon name="back" />
    </Button>
  );
}
