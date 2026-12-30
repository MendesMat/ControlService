import type { ComponentType } from "react";
import type { ScreenProps } from "../common/screen";
import { PermissionProfilesScreen } from "../permission-profiles/PermissionProfilesScreen";

/** The screens already built, by key; the others are under construction (NAV-18). */
export const readyScreens: Record<string, ComponentType<ScreenProps>> = {
  "gerenciamento/permissoes": PermissionProfilesScreen,
};
