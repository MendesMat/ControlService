// The routes are kept here, without a package. The address follows the active tab
// (NAV-13): `#/{area}/{screen}`, where `{area}/{screen}` is the key of the screen, or `#/` for Home.

/** Writes the address without adding a step to the history of the browser. */
export function showAddress(screenKey = "", isNew = false) {
  history.replaceState(null, "", `#/${screenKey}${isNew ? "/novo" : ""}`);
}

export type Route = { screenKey: string } | "home" | "unknown";

/** What the address asks for, among the screens that exist. */
export function readAddress(
  hash: string,
  screens: ReadonlyMap<string, unknown>,
): Route {
  const screenKey = hash.replace(/^#\/?/, "");
  if (!screenKey) return "home";
  return screens.has(screenKey) ? { screenKey } : "unknown";
}
