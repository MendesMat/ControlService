import { useEffect, useEffectEvent, useRef } from "react";
import { markStep, stepOf } from "./routes";

type BrowserHistory = {
  /** The Back button of the browser was used. */
  onBack: () => void;
  /** Writes in the address bar what the active tab shows. */
  onReturn: () => void;
  /** Goes to an address the person typed, and writes the address of what is shown. */
  onAddress: () => void;
};

/**
 * The history of the browser, as the system uses it (NAV-05, NAV-13). Only a navigation inside a
 * tab adds a step, so that there is something for the Back button of the browser to leave. Each
 * entry of the system is numbered, which tells going back from going forward; an address the
 * person types creates an entry without a number.
 */
export function useBrowserHistory({
  onBack,
  onReturn,
  onAddress,
}: BrowserHistory) {
  // The number of the entry the browser should be at.
  const position = useRef(0);

  const popped = useEffectEvent(() => {
    const step = stepOf(history.state);
    if (step === undefined) return;
    // Which screen the tab goes back to is decided by the tab, not by the entries of the
    // browser, so the entry just left is returned to. A forward move does nothing.
    if (step < position.current) {
      history.forward();
      return onBack();
    }
    position.current = step;
    onReturn();
  });

  const typed = useEffectEvent(() => {
    // Moving between entries of the system also changes the address, and asks for nothing.
    if (stepOf(history.state) !== undefined) return;
    onAddress();
    position.current += 1;
    markStep(position.current);
  });

  useEffect(() => {
    // Each screen has its own place (NAV-20), which the one the browser keeps would override.
    history.scrollRestoration = "manual";
    const step = stepOf(history.state) ?? 0;
    position.current = step;
    markStep(step);

    const popState = () => popped();
    const hashChange = () => typed();
    window.addEventListener("popstate", popState);
    window.addEventListener("hashchange", hashChange);
    return () => {
      window.removeEventListener("popstate", popState);
      window.removeEventListener("hashchange", hashChange);
    };
  }, []);

  /**
   * To be called while the click is handled: a browser skips, on its Back button, a step added
   * without one.
   */
  function addStep() {
    position.current += 1;
    history.pushState({ step: position.current }, "");
  }

  return { addStep };
}
