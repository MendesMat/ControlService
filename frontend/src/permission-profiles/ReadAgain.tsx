import { type ReactNode, useState } from "react";

/** Reading again starts the content over, as if it had just been opened. */
export function ReadAgain({
  children,
}: {
  children: (readAgain: () => void) => ReactNode;
}) {
  const [reading, setReading] = useState(0);
  const readAgain = () => setReading((current) => current + 1);

  return <div key={reading}>{children(readAgain)}</div>;
}
