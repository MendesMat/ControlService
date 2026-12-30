import { addressOf, type View } from "../common/screen";
import { readyScreens } from "./readyScreens";

// The routes are kept here, without a package. The address follows the active tab
// (NAV-13): `#/{area}/{screen}`, where `{area}/{screen}` is the key of the screen, or `#/` for Home.

/** Writes the address without adding a step to the history of the browser. */
export function showAddress(screenKey = "", view: View = { kind: "list" }) {
  history.replaceState(null, "", addressOf(screenKey, view));
}

export type Route = { screenKey: string; view: View } | "home" | "unknown";

/** What the address asks for, among the screens that exist. */
export function readAddress(
  hash: string,
  screens: ReadonlyMap<string, unknown>,
): Route {
  const path = hash.replace(/^#\/?/, "");
  if (!path) return "home";
  const screenKey = path.replace(/\/novo$/, "");
  const isNew = screenKey !== path;
  // Only the screens with a form have an address for a new record.
  if (!screens.has(screenKey) || (isNew && !(screenKey in readyScreens))) {
    return "unknown";
  }
  return { screenKey, view: { kind: isNew ? "new" : "list" } };
}
