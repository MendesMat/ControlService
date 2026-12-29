/**
 * Replaces `matchMedia` and `scrollIntoView`, so a test chooses whether the device prefers the dark theme and
 * whether its screen is narrow.
 */
export function fakeDevice({ dark = false, narrow = false } = {}) {
  const matches = (query: string) =>
    query.includes("dark") ? dark : query.includes("max-width") && narrow;

  // jsdom does not scroll, so it does not have this either.
  Element.prototype.scrollIntoView = () => {};

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: matches(query),
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
}
