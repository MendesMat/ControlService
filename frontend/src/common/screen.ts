import type { AccessLevel } from "./access";

/** What the frame gives to a screen that is built. */
export type ScreenProps = {
  /** The level of the person on this screen. */
  level: AccessLevel;
};
