import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import {
  type Answer,
  fakeApi,
  fakeRead,
  json,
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

/** An answer that arrives only when the test says so. */
function heldAnswer() {
  let resolve: (response: Response) => void;
  let reject: (error: Error) => void;
  const response = new Promise<Response>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });

  return {
    answer: () => response,
    arrive: async (answer: Answer) => {
      await act(async () => resolve(await answer()));
    },
    fail: async () => {
      await act(async () => reject(new TypeError("Failed to fetch")));
    },
  };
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
    [
      "Bruno Lima Bruno Alves Lima",
      "bruno.lima",
      "Ativo",
      "Financeiro, Vendedor",
    ],
    ["Carla Dias Carla Dias Alves", "carla.dias", "Ativo", "Nenhum perfil"],
  ]);
  expect(document.activeElement).toBe(heading("Usuários"));
});

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

// #150-T02
test("lets the list be read again when it does not load", async () => {
  const first = heldAnswer();
  const { actor, requests } = await openList([first.answer, page(users)]);

  expect(
    await screen.findByText("Carregando…", { selector: ".loading" }),
  ).toBeDefined();
  await waitFor(() => expect(searches(requests)).toHaveLength(1));
  await first.fail();
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    noAnswerMessage,
  );
  await actor.click(screen.getByRole("button", { name: "Tentar de novo" }));

  expect(await screen.findByRole("table")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

const searchField = () =>
  screen.getByLabelText<HTMLInputElement>("Buscar por nome, login ou CPF");

const lastSearch = (requests: SentRequest[]) => searches(requests).at(-1)!.body;

// #150-T03
test("searches after the person stops typing", async () => {
  const { actor, requests } = await openList([page(users), page([users[1]])]);
  await screen.findByRole("table");

  await actor.type(searchField(), "lima");

  await waitFor(() => expect(cellsOfRows()).toHaveLength(1));
  expect(searches(requests)).toHaveLength(2);
  expect(lastSearch(requests)).toMatchObject({ search: "lima" });
});

// #150-T04
test("keeps the searched text out of the address and of the browser", async () => {
  const { actor, requests } = await openList();
  await screen.findByRole("table");

  await actor.type(searchField(), "529.982");

  await waitFor(() => expect(searches(requests)).toHaveLength(2));
  expect(lastSearch(requests)).toMatchObject({ search: "529.982" });
  expect(searches(requests).map(({ url }) => url)).toEqual([
    searchUrl,
    searchUrl,
  ]);
  expect(location.href).not.toContain("529");
  expect(JSON.stringify({ ...localStorage })).not.toContain("529");
});

const statusField = () => screen.getByLabelText<HTMLSelectElement>("Situação");

// #150-T05
test("filters by status", async () => {
  const gone = { ...user("Diego Reis"), status: "inactive" };
  const { actor, requests } = await openList([
    page(users),
    page([gone]),
    page([...users, gone]),
  ]);
  await screen.findByRole("table");
  expect(statusField().selectedOptions[0].textContent).toBe("Ativos");
  expect(
    [...statusField().options].map((option) => option.textContent),
  ).toEqual(["Ativos", "Só desativados", "Todos"]);

  await actor.selectOptions(statusField(), "Só desativados");

  await waitFor(() => expect(cellsOfRows()).toHaveLength(1));
  expect(lastSearch(requests)).toMatchObject({ status: "inactive" });
  expect(cellsOfRows()[0]).toContain("Desativado");

  await actor.selectOptions(statusField(), "Todos");

  await waitFor(() => expect(cellsOfRows()).toHaveLength(4));
  expect(lastSearch(requests)).toMatchObject({ status: "all" });
});

const button = (name: string) => screen.getByRole("button", { name });

/** A page of a list with 23 users. */
const pageOf23 = (number: number) =>
  page([user(`Pessoa ${number}`)], 23, number);

/** Waits for the page to be on screen. */
const shows = (text: string) => screen.findByText(text);

// #150-T06
test("changes the page keeping the search and the status", async () => {
  const { actor, requests } = await openList([
    pageOf23(1),
    pageOf23(1),
    pageOf23(1),
    pageOf23(2),
    pageOf23(1),
  ]);
  await shows("Página 1 de 3");
  expect(screen.getByRole("status").textContent).toBe("23 usuários");
  await actor.type(searchField(), "pessoa");
  await waitFor(() => expect(searches(requests)).toHaveLength(2));
  await actor.selectOptions(statusField(), "Todos");
  await waitFor(() => expect(searches(requests)).toHaveLength(3));

  await actor.click(button("Próxima"));

  await shows("Página 2 de 3");
  expect(lastSearch(requests)).toMatchObject({
    page: 2,
    search: "pessoa",
    status: "all",
  });
  expect(document.activeElement).toBe(button("Próxima"));

  await actor.click(button("Anterior"));

  await shows("Página 1 de 3");
  expect(lastSearch(requests)).toMatchObject({ page: 1 });
});

// #150-T07
test("goes back to page 1 when the search or the status changes", async () => {
  const { actor, requests } = await openList([
    pageOf23(1),
    pageOf23(2),
    pageOf23(1),
    pageOf23(2),
    pageOf23(1),
  ]);
  await shows("Página 1 de 3");

  await actor.click(button("Próxima"));
  await shows("Página 2 de 3");
  await actor.type(searchField(), "pessoa");

  await shows("Página 1 de 3");
  expect(lastSearch(requests)).toMatchObject({ page: 1, search: "pessoa" });

  await actor.click(button("Próxima"));
  await shows("Página 2 de 3");
  await actor.selectOptions(statusField(), "Todos");

  await shows("Página 1 de 3");
  expect(lastSearch(requests)).toMatchObject({ page: 1, status: "all" });
});

// #150-T08
test("does not go past the first or the last page", async () => {
  const { actor, requests } = await openList([
    pageOf23(1),
    pageOf23(2),
    pageOf23(3),
  ]);
  await shows("Página 1 de 3");
  expect(button("Anterior").getAttribute("aria-disabled")).toBe("true");

  await actor.click(button("Anterior"));

  expect(searches(requests)).toHaveLength(1);
  expect(button("Próxima").getAttribute("aria-disabled")).toBeNull();
  await actor.click(button("Próxima"));
  await shows("Página 2 de 3");
  await actor.click(button("Próxima"));
  await shows("Página 3 de 3");
  expect(button("Próxima").getAttribute("aria-disabled")).toBe("true");

  await actor.click(button("Próxima"));

  expect(searches(requests)).toHaveLength(3);
});

// #150-T09
test("shows only the total when there is one page", async () => {
  await openList([page([admin])]);

  await screen.findByRole("table");

  expect(screen.getByRole("status").textContent).toBe("1 usuário");
  expect(screen.queryByText(/^Página/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Anterior" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Próxima" })).toBeNull();
});

// #150-T10
test("goes to the last page when the one asked for no longer exists", async () => {
  const { actor, requests } = await openList([
    pageOf23(1),
    pageOf23(2),
    page([], 12, 3),
    page([user("Pessoa 11")], 12, 2),
  ]);
  await shows("Página 1 de 3");
  await actor.click(button("Próxima"));
  await shows("Página 2 de 3");

  await actor.click(button("Próxima"));

  await waitFor(() => expect(searches(requests)).toHaveLength(4));
  expect(lastSearch(requests)).toMatchObject({ page: 2 });
  expect(await shows("Página 2 de 2")).toBeDefined();
  await waitFor(() => expect(cellsOfRows()).toHaveLength(1));
});

// #150-T11
test("says that the search found nobody", async () => {
  const { actor } = await openList([page(users), page([])]);
  await screen.findByRole("table");

  await actor.type(searchField(), "zulmira");

  expect(
    await screen.findByText(
      "Nenhum usuário encontrado. Confira a escrita da busca e a situação escolhida.",
    ),
  ).toBeDefined();
  expect(screen.queryByRole("table")).toBeNull();
});

// #150-T12
test("says that nobody has the chosen status", async () => {
  const { actor } = await openList([page(users), page([])]);
  await screen.findByRole("table");

  await actor.selectOptions(statusField(), "Só desativados");

  expect(
    await screen.findByText("Nenhum usuário nesta situação."),
  ).toBeDefined();
  expect(screen.queryByRole("table")).toBeNull();
});

// #150-T13
test("discards the late answer of an earlier search", async () => {
  const first = heldAnswer();
  const second = heldAnswer();
  const { actor, requests } = await openList([
    page(users),
    first.answer,
    second.answer,
  ]);
  await screen.findByRole("table");
  await actor.type(searchField(), "bru");
  await waitFor(() => expect(searches(requests)).toHaveLength(2));
  await actor.type(searchField(), "no");
  await waitFor(() => expect(searches(requests)).toHaveLength(3));

  await second.arrive(page([users[1]]));
  await first.arrive(page([users[2]]));

  expect(cellsOfRows()).toHaveLength(1);
  expect(cellsOfRows()[0][1]).toBe("bruno.lima");
});

// #150-T18
test("discards the late failure of an earlier search", async () => {
  const first = heldAnswer();
  const second = heldAnswer();
  const { actor, requests } = await openList([
    page(users),
    first.answer,
    second.answer,
  ]);
  await screen.findByRole("table");
  await actor.type(searchField(), "bru");
  await waitFor(() => expect(searches(requests)).toHaveLength(2));
  await actor.type(searchField(), "no");
  await waitFor(() => expect(searches(requests)).toHaveLength(3));

  await second.arrive(page([users[1]]));
  await first.fail();

  expect(screen.queryByRole("alert")).toBeNull();
  expect(cellsOfRows()).toHaveLength(1);
  expect(cellsOfRows()[0][1]).toBe("bruno.lima");
});

const menuButton = (name: string) =>
  within(screen.getByRole("navigation", { name: "Menu principal" })).getByRole(
    "button",
    { name },
  );

const panel = () => within(screen.getByRole("tabpanel"));

/** Opens one more tab of Usuários, from the menu. */
async function openAnotherTab(actor: UserEvent) {
  const area = menuButton("Gerenciamento");
  if (area.getAttribute("aria-expanded") === "false") await actor.click(area);
  await actor.click(menuButton("Usuários"));
}

// #150-T14
test("reads the list again with the same filters on return to the tab", async () => {
  const reread = heldAnswer();
  const { actor, requests } = await openList([
    pageOf23(1),
    pageOf23(1),
    pageOf23(1),
    pageOf23(2),
    pageOf23(1),
    reread.answer,
  ]);
  await shows("Página 1 de 3");
  await actor.type(searchField(), "pessoa");
  await waitFor(() => expect(searches(requests)).toHaveLength(2));
  await actor.selectOptions(statusField(), "Todos");
  await waitFor(() => expect(searches(requests)).toHaveLength(3));
  await actor.click(button("Próxima"));
  await shows("Página 2 de 3");
  await openAnotherTab(actor);
  await waitFor(() => expect(searches(requests)).toHaveLength(5));
  expect(panel().getByLabelText("Situação")).toHaveProperty("value", "active");
  expect(panel().getByRole("searchbox")).toHaveProperty("value", "");

  await actor.click(screen.getAllByRole("tab")[0]);

  await waitFor(() => expect(searches(requests)).toHaveLength(6));
  expect(lastSearch(requests)).toEqual({
    page: 2,
    pageSize: 10,
    search: "pessoa",
    status: "all",
  });
  expect(panel().getByRole("searchbox")).toHaveProperty("value", "pessoa");
  expect(panel().getByLabelText("Situação")).toHaveProperty("value", "all");
  expect(panel().getByText("pessoa.2")).toBeDefined();
  await reread.arrive(page([user("Nova Pessoa")], 23, 2));
  expect(panel().getByText("nova.pessoa")).toBeDefined();
});

// #150-T15
test("keeps the list when reading it again fails", async () => {
  const { actor, requests } = await openList([
    page(users),
    page(users),
    page(users),
    json(500, {
      code: "internal_error",
      message: noAnswerMessage,
    }),
    page([users[0]]),
  ]);
  await screen.findByRole("table");
  await actor.type(searchField(), "a");
  await waitFor(() => expect(searches(requests)).toHaveLength(2));
  await openAnotherTab(actor);
  await waitFor(() => expect(searches(requests)).toHaveLength(3));

  await actor.click(screen.getAllByRole("tab")[0]);

  expect(await panel().findByRole("alert")).toHaveProperty(
    "textContent",
    noAnswerMessage,
  );
  expect(panel().getByRole("table")).toBeDefined();
  await actor.click(panel().getByRole("button", { name: "Tentar de novo" }));

  await waitFor(() => expect(panel().queryByRole("alert")).toBeNull());
  expect(lastSearch(requests)).toMatchObject({ search: "a" });
  await waitFor(() => expect(cellsOfRows()).toHaveLength(1));
});

// #150-T16
// #151-T04
test("warns that a user has no address for a copy", async () => {
  history.replaceState(
    null,
    "",
    `${listAddress}/novo?copiar=0192f1a3-9e2b-7c4d-8a1f-3b5c7d9e1f20`,
  );
  fakeApi(session());
  render(<App />);

  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Esta tela não existe. Confira o endereço ou escolha uma tela no menu.",
  );
  expect(screen.queryByRole("tab")).toBeNull();
});
