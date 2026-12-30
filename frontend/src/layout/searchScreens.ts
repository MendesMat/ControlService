import type { Area } from "../common/access";

/** Without accents and in lowercase, so "veiculos" finds "Veículos". */
function comparable(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

/** The screens whose name, or the name of their area, has the text searched (NAV-01). */
export function searchScreens(areas: Area[], query: string): Area[] {
  const searched = comparable(query);
  const matches = (name: string) => comparable(name).includes(searched);

  return areas
    .map((area) => ({
      ...area,
      screens: matches(area.label)
        ? area.screens
        : area.screens.filter((screen) => matches(screen.label)),
    }))
    .filter((area) => area.screens.length > 0);
}
