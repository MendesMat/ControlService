/**
 * Replaces `matchMedia`, so a test chooses whether the device prefers the dark theme and
 * whether its screen is narrow.
 */
export function fakeDevice({ dark = false, narrow = false } = {}) {
  const matches = (query: string) =>
    query.includes("dark") ? dark : query.includes("max-width") && narrow;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: matches(query),
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
}
