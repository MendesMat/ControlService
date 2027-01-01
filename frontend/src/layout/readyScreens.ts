import type { ComponentType } from "react";
import type { ScreenProps } from "../common/screen";
import { PermissionProfilesScreen } from "../permission-profiles/PermissionProfilesScreen";
import { UsersScreen } from "../users/UsersScreen";

type ReadyScreen = {
  Component: ComponentType<ScreenProps>;
  /** What names the tabs of its records; a screen without it is only a list. */
  records?: {
    /** Names the tab of the form of a new record. */
    newTitle: string;
    /** Names the tab of a record while its name is not read. */
    recordTitle: string;
    /** Whether the screen has an address for the copy of a record. */
    acceptsCopy?: boolean;
  };
};

/** The screens already built, by key; the others are under construction (NAV-18). */
export const readyScreens: Record<string, ReadyScreen> = {
  "gerenciamento/permissoes": {
    Component: PermissionProfilesScreen,
    records: {
      newTitle: "Novo perfil",
      recordTitle: "Perfil",
      acceptsCopy: true,
    },
  },
  "gerenciamento/usuarios": {
    Component: UsersScreen,
    records: { newTitle: "Novo usuário", recordTitle: "Usuário" },
  },
};
