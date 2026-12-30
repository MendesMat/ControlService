import type { Area } from "../common/access";
import type { Person } from "./menuApi";

/** The areas and screens the person can open, in the order of the API (PERM-08). */
export function allowedAreas(areas: Area[], levels: Person["levels"]): Area[] {
  const allowed = new Set(
    levels
      .filter(({ level }) => level !== "negado")
      .map(({ screen }) => screen),
  );

  return areas
    .map((area) => ({
      ...area,
      screens: area.screens.filter((screen) => allowed.has(screen.key)),
    }))
    .filter((area) => area.screens.length > 0);
}
