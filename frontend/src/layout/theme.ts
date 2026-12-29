export type Theme = "light" | "dark";

const storageKey = "control-service:theme";

/** The theme the person chose, or `null` to follow the device (NAV-16). */
export function chosenTheme(): Theme | null {
  const stored = localStorage.getItem(storageKey);
  return stored === "light" || stored === "dark" ? stored : null;
}

/** Without `data-theme`, the page follows the device. */
export function applyTheme(theme: Theme | null) {
  if (theme) document.documentElement.dataset.theme = theme;
}

export function chooseTheme(theme: Theme) {
  localStorage.setItem(storageKey, theme);
  applyTheme(theme);
}
