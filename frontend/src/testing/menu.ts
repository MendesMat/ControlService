// What `GET /api/v1/me` and `GET /api/v1/screens` answer, with fictitious people.

const area = (id: string, label: string, screens: [string, string][]) => ({
  id,
  label,
  screens: screens.map(([key, name]) => ({ key: `${id}/${key}`, label: name })),
});

export const catalog = {
  areas: [
    area("gerenciamento", "Gerenciamento", [
      ["usuarios", "Usuários"],
      ["permissoes", "Permissões"],
      ["veiculos", "Veículos"],
    ]),
    area("comercial", "Comercial", [
      ["clientes", "Clientes"],
      ["renovacoes", "Renovações"],
    ]),
    area("financeiro", "Financeiro", [["contas-a-pagar", "Contas a Pagar"]]),
  ],
};

const everyScreen = catalog.areas.flatMap((area) =>
  area.screens.map((screen) => screen.key),
);

/** Without `levels`, the person is a manager of every screen. */
export function me(
  displayName = "Ana Souza",
  levels: Record<string, string> = Object.fromEntries(
    everyScreen.map((screen) => [screen, "gerenciador"]),
  ),
  id = "ana",
) {
  return {
    id,
    displayName,
    login: "pessoa.teste",
    levels: everyScreen.map((screen) => ({
      screen,
      level: levels[screen] ?? "negado",
    })),
  };
}
