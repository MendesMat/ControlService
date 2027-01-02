import type { AccessLevel, Area } from "./access";

/** What a form tells its tab: whether closing it now would lose what was typed. */
export type FormState = "clean" | "dirty" | "saving";

/** What a tab shows of its screen (NAV-03): the list, the form of a new record or a record. */
export type View =
  | { kind: "list" }
  /** With `copyOf`, filled with the data of the record being duplicated. */
  | { kind: "new"; copyOf?: string }
  | { kind: "record"; id: string };

/** What the address has after the key of the screen. */
export function pathOf(view: View) {
  if (view.kind === "list") return "";
  if (view.kind === "record") return `/${view.id}`;
  return view.copyOf ? `/novo?copiar=${view.copyOf}` : "/novo";
}

/** The address of a view of a screen (NAV-13). */
export function addressOf(screenKey: string, view: View) {
  return `#/${screenKey}${pathOf(view)}`;
}

/** The way to the screen seen before in the same tab (NAV-05). */
export type Back = {
  /** The name the tab had on that screen. */
  destination: string;
  /** While the record is being saved or deleted it does not answer (NAV-19). */
  busy: boolean;
  onBack: () => void;
};

/** What the frame gives to a screen that is built. */
export type ScreenProps = {
  /** Who is using the system. */
  userId: string;
  /** The level of the person on this screen. */
  level: AccessLevel;
  /** Whether the tab of the screen is the one being seen. */
  isActive: boolean;
  /** The screen catalog, in the order of the menu. */
  areas: Area[];
  screenKey: string;
  view: View;
  /** None when the tab has no screen before this one. */
  back?: Back;
  /** Changes what the tab shows, asking first when there are changes (NAV-07). */
  onNavigate: (view: View) => void;
  /** Whether the person has access to a screen. */
  canOpen: (screenKey: string) => boolean;
  /**
   * Opens a view in one more tab, which becomes the active one (NAV-04): of this screen or,
   * with its key, of another one.
   */
  onOpenTab: (view: View, screenKey?: string) => void;
  /** The stored name of the open record, which names the tab; none while it is not read. */
  onTabNameChange: (name?: string) => void;
  /** A record was saved: the tab goes back to the list, with the message at the top. */
  onSaved: (message: string) => void;
  onFormStateChange: (state: FormState) => void;
};
