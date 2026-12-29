import { useSyncExternalStore } from "react";

/** Whether the device answers the media query, following its changes. */
export function useMediaQuery(query: string) {
  function subscribe(onChange: () => void) {
    const list = window.matchMedia(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
  );
}
