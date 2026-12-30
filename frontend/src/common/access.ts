// The screen catalog and the access levels, as the API sends them.

export type CatalogScreen = { key: string; label: string };

export type Area = { id: string; label: string; screens: CatalogScreen[] };

/** In order: each level includes what the previous one allows (PERM-02). */
export const accessLevels = [
  { id: "negado", label: "Negado", description: "Não vê a tela." },
  {
    id: "leitor",
    label: "Leitor",
    description: "Vê as informações, mas não altera nada.",
  },
  {
    id: "editor",
    label: "Editor",
    description: "Vê, cadastra e altera informações.",
  },
  {
    id: "gerenciador",
    label: "Gerenciador",
    description: "Faz tudo, inclusive excluir e desativar registros.",
  },
] as const;

export type AccessLevel = (typeof accessLevels)[number]["id"];

export type ScreenLevel = { screen: string; level: AccessLevel };

export function canEdit(level: AccessLevel) {
  return level === "editor" || level === "gerenciador";
}
