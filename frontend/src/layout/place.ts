import { panelElementId } from "./tabIds";

/*
 * Where a screen was left on the page (NAV-20). It is counted from the start of the content of
 * the tab, and not from the top of the page, so that a notice that has since left does not move
 * it. Without a place, the screen is at the top of the page.
 */

const contentOf = (tabId: number) =>
  document.getElementById(panelElementId(tabId))!;

export function readPlace(tabId: number) {
  if (window.scrollY === 0) return undefined;

  return -contentOf(tabId).getBoundingClientRect().top;
}

/* Nothing is returned: a browser may answer a scroll with a promise, which an effect of React
   would take for its cleanup. */
export function goToPlace(tabId: number, place?: number) {
  if (place === undefined) {
    window.scrollTo(0, 0);
    return;
  }

  const contentTop = contentOf(tabId).getBoundingClientRect().top;
  window.scrollTo(0, window.scrollY + contentTop + place);
}
