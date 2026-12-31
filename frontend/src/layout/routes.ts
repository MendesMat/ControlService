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
  if (screens.has(path)) return { screenKey: path, view: { kind: "list" } };

  // Only the screens with records have addresses for them.
  const cut = path.lastIndexOf("/");
  const screenKey = path.slice(0, cut);
  const view = viewOf(path.slice(cut + 1));
  if (!view || !screens.has(screenKey) || !hasAddress(screenKey, view)) {
    return "unknown";
  }
  return { screenKey, view };
}

/** A new record needs a screen with a form; a stored one, or its copy, one that opens records. */
function hasAddress(screenKey: string, view: View) {
  const records = readyScreens[screenKey]?.records;
  const isBlankForm = view.kind === "new" && !view.copyOf;

  return Boolean(isBlankForm ? records : records?.recordTitle);
}

const guid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/** What the last part of an address asks of its screen; none when it means nothing. */
function viewOf(last: string): View | undefined {
  if (last === "novo") return { kind: "new" };
  const [start, copyOf = ""] = last.split("?copiar=");
  if (start === "novo" && guid.test(copyOf)) return { kind: "new", copyOf };
  return guid.test(last) ? { kind: "record", id: last } : undefined;
}
