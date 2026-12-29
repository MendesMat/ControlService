import { getWithSession } from "../common/session";

export type CatalogScreen = { key: string; label: string };

export type Area = { id: string; label: string; screens: CatalogScreen[] };

export type Person = {
  displayName: string;
  levels: { screen: string; level: string }[];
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
