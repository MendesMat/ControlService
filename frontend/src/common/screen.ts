import type { AccessLevel, Area } from "./access";

/** What a form tells its tab: whether closing it now would lose what was typed. */
export type FormState = "clean" | "dirty" | "saving";

/** What the frame gives to a screen that is built. */
export type ScreenProps = {
  /** The level of the person on this screen. */
  level: AccessLevel;
  /** Whether the tab of the screen is the one being seen. */
  isActive: boolean;
  /** The screen catalog, in the order of the menu. */
  areas: Area[];
  /** The tab shows the form of a new record, not the list (NAV-03). */
  isNew: boolean;
  onNew: () => void;
  onBack: () => void;
  /** A record was saved: the tab goes back to the list, with the message at the top. */
  onSaved: (message: string) => void;
  onFormStateChange: (state: FormState) => void;
};
