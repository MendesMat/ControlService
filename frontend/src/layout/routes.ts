// The routes are kept here, without a package (decision 38). The address follows the active tab
// (NAV-13): `#/{area}/{screen}`, where `{area}/{screen}` is the key of the screen, or `#/` for Home.

/** Writes the address without adding a step to the history of the browser. */
export function showAddress(screenKey = "") {
  history.replaceState(null, "", `#/${screenKey}`);
}
