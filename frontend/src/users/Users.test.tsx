import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import {
  type Answer,
  fakeApi,
  fakeRead,
  json,
  networkFailure,
  type SentRequest,
} from "../testing/fakeApi";
import { fakeDevice } from "../testing/fakeDevice";
import { fakeLocks } from "../testing/fakeLocks";
import { me } from "../testing/menu";
import { session } from "../testing/system";

beforeEach(() => {
  fakeLocks();
  fakeDevice();
  localStorage.clear();
});

const searchUrl = "/api/v1/users/search";
const listAddress = "#/gerenciamento/usuarios";

const user = (
  displayName: string,
  { fullName = `${displayName} Alves`, profileNames = [] as string[] } = {},
) => ({
  id: displayName,
  login: displayName.toLowerCase().replace(" ", "."),
  displayName,
  fullName,
  status: "active",
  isSystem: false,
  profileNames,
});

const admin = {
  ...user("Admin", {
    fullName: "Administrador do sistema",
    profileNames: ["Gerenciador"],
  }),
  isSystem: true,
};

const users = [
  admin,
  user("Bruno Lima", {
    fullName: "Bruno Alves Lima",
    profileNames: ["Financeiro", "Vendedor"],
  }),
  user("Carla Dias"),
];

const page = (items: unknown[], totalCount = items.length, number = 1) =>
  json(200, { items, page: number, pageSize: 10, totalCount });

/** Opens the system at the list, with the answers to each search, in order. */
async function openList(answers: Answer[] = [page(users)], level = "leitor") {
  history.replaceState(null, "", listAddress);
  const requests = fakeApi(session());
  fakeRead(
    "/api/v1/me",
    json(200, me("Ana Souza", { "gerenciamento/usuarios": level })),
  );
  fakeRead(searchUrl, ...answers);
  const actor = userEvent.setup();
  render(<App />);
  await screen.findByRole("tab");
  return { actor, requests };
}

const searches = (requests: SentRequest[]) =>
  requests.filter(({ url }) => url === searchUrl);

const heading = (name: string) =>
  screen.getByRole("heading", { level: 1, name });

const cellsOfRows = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    );

// #150-T01
test("lists the users with login, status and profiles", async () => {
  const { requests } = await openList();

  await screen.findByRole("table");

  expect(searches(requests)).toMatchObject([
    {
      method: "POST",
      body: { page: 1, pageSize: 10, search: "", status: "active" },
    },
  ]);
  expect(cellsOfRows()).toEqual([
    ["Admin SistemaAdministrador do sistema", "admin", "Ativo", "Gerenciador"],
    ["Bruno Lima Bruno Alves Lima", "bruno.lima", "Ativo", "Financeiro, Vendedor"],
    ["Carla Dias Carla Dias Alves", "carla.dias", "Ativo", "Nenhum perfil"],
  ]);
  expect(document.activeElement).toBe(heading("Usuários"));
});

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

// #150-T02
test("lets the list be read again when it does not load", async () => {
  const { actor } = await openList([networkFailure, page(users)]);

  expect(
    await screen.findByText("Carregando…", { selector: ".loading" }),
  ).toBeDefined();
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    noAnswerMessage,
  );
  await actor.click(screen.getByRole("button", { name: "Tentar de novo" }));

  expect(await screen.findByRole("table")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});
