import type { AccessLevel, Area } from "./access";

/** What the frame gives to a screen that is built. */
export type ScreenProps = {
  /** The level of the person on this screen. */
  level: AccessLevel;
  /** The screen catalog, in the order of the menu. */
  areas: Area[];
  /** The tab shows the form of a new record, not the list (NAV-03). */
  isNew: boolean;
  onNew: () => void;
  onBack: () => void;
};
