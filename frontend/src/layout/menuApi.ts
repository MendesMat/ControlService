import type { Area, CatalogScreen, ScreenLevel } from "../common/access";
import { getWithSession } from "../common/session";

export type Person = {
  id: string;
  displayName: string;
  levels: ScreenLevel[];
};

/** A screen of the menu that the person has open. */
export type OpenScreen = CatalogScreen & { areaLabel: string };

export type MenuData = { person: Person; areas: Area[] };

export async function loadMenu(): Promise<MenuData> {
  const [person, { areas }] = await Promise.all([
    getWithSession<Person>("/api/v1/me"),
    getWithSession<{ areas: Area[] }>("/api/v1/screens"),
  ]);

  return { person, areas };
}
