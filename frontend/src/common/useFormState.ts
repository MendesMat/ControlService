import { useEffect, useEffectEvent } from "react";
import type { FormState } from "./screen";

/** Tells the tab whether closing it now would lose what was typed (NAV-07, NAV-19). */
export function useFormState(
  { isDirty, isBusy }: { isDirty: boolean; isBusy: boolean },
  onStateChange: (state: FormState) => void,
) {
  const editing: FormState = isDirty ? "dirty" : "clean";
  const state: FormState = isBusy ? "saving" : editing;
  const report = useEffectEvent(onStateChange);

  useEffect(() => report(state), [state]);
  // A form that leaves the screen has nothing left to lose.
  useEffect(() => () => report("clean"), []);
}
