import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import {
  fakeApi,
  fakeRead,
  json,
  networkFailure,
  noAnswerYet,
  noContent,
} from "../testing/fakeApi";
import { fakeDevice } from "../testing/fakeDevice";
import { fakeLocks } from "../testing/fakeLocks";
import { catalog, me } from "../testing/menu";

beforeEach(() => {
  fakeLocks();
  fakeDevice();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

const session = (userId = "ana", mustChangePassword = false) =>
  json(200, {
    userId,
    accessToken: `token-${userId}`,
    expiresIn: 900,
    mustChangePassword,
  });

/** Opens the system with a session already there and waits for the home screen. */
async function openSystem() {
  render(<App />);
  await screen.findByRole("button", { name: "Sair" });
}

// #145-T04
test("shows the name of the person signed in", async () => {
  const requests = fakeApi(session());

  await openSystem();
  await screen.findByText("Ana Souza");

  expect(screen.getByRole("banner").textContent).toContain("Ana Souza");
  for (const url of ["/api/v1/me", "/api/v1/screens"]) {
    const read = requests.find((request) => request.url === url);
    expect(read?.method).toBe("GET");
    expect(read?.headers.get("Authorization")).toBe("Bearer token-ana");
  }
});

// #145-T05
test.each([
  ["Ana Souza", "AS"],
  ["Ana Maria Souza", "AS"],
  ["Admin", "AD"],
])("forms the initials of the person (%s)", async (displayName, initials) => {
  fakeApi(session());
  fakeRead("/api/v1/me", json(200, me(displayName)));

  await openSystem();

  expect(await screen.findByText(initials)).toBeDefined();
});

const title = () => screen.getByRole("heading", { level: 1 }).textContent;

// #145-T07
test("shows that it is loading while reading the menu", async () => {
  const requests = fakeApi(session());
  fakeRead("/api/v1/me", noAnswerYet);
  render(<App />);

  await waitFor(() => expect(requests).toHaveLength(3));
  expect(screen.queryByRole("banner")).toBeNull();

  expect(title()).toBe("Control Service");
  expect(screen.getByText("Carregando…")).toBeDefined();
  expect(screen.queryByRole("navigation")).toBeNull();
});

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

const unexpectedMessage =
  "Não foi possível concluir a operação. Tente de novo em alguns minutos.";

const unexpected = json(500, {
  code: "unexpected_error",
  message: unexpectedMessage,
});

// #145-T08
test.each([
  ["no answer", networkFailure, noAnswerMessage],
  ["500", unexpected, unexpectedMessage],
])("warns when the menu does not load (%s)", async (_, answer, message) => {
  fakeApi(session());
  fakeRead("/api/v1/screens", answer);

  render(<App />);

  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Sair" })).toBeDefined();
});

// #145-T09
test("shows the menu after trying again", async () => {
  fakeApi(session());
  fakeRead("/api/v1/screens", networkFailure, json(200, catalog));
  const user = userEvent.setup();
  render(<App />);

  await user.click(
    await screen.findByRole("button", { name: "Tentar de novo" }),
  );

  expect(await screen.findByRole("banner")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

const sessionEndedMessage =
  "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.";

const sessionExpired = json(401, {
  code: "session_expired",
  message: sessionEndedMessage,
});

// #145-T10
test("returns to the sign-in screen when the session ends while reading the menu", async () => {
  fakeApi(session(), sessionExpired, sessionExpired);
  fakeRead("/api/v1/me", sessionExpired);
  fakeRead("/api/v1/screens", sessionExpired);

  render(<App />);

  expect((await screen.findByRole("alert")).textContent).toBe(
    sessionEndedMessage,
  );
  expect(title()).toBe("Entrar");
});

// #145-T11
test("asks for the new password before reading the menu", async () => {
  const requests = fakeApi(session("ana", true));

  render(<App />);
  await screen.findByRole("heading", { name: "Crie uma senha nova" });

  expect(requests.map((request) => request.url)).toEqual([
    "/api/v1/auth/refresh",
  ]);
});

const menuNav = () =>
  screen.getByRole("navigation", { name: "Menu principal" });

/** The names of the buttons of the menu, areas and screens, as shown. */
const menuItems = () =>
  within(menuNav())
    .queryAllByRole("button")
    .map((button) => button.textContent);

const areaButton = (name: string) =>
  within(menuNav()).getByRole("button", { name });

/** Opens the system for someone with the given levels on the screens. */
async function openMenu(levels?: Record<string, string>) {
  fakeApi(session());
  fakeRead("/api/v1/me", json(200, me("Ana Souza", levels)));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("navigation", { name: "Menu principal" });
  return user;
}

// #145-T12
test("shows only the screens with access and the areas with a screen", async () => {
  const user = await openMenu({
    "gerenciamento/usuarios": "leitor",
    "comercial/clientes": "editor",
  });

  expect(menuItems()).toEqual(["Gerenciamento", "Comercial"]);
  await user.click(areaButton("Gerenciamento"));
  expect(menuItems()).toEqual(["Gerenciamento", "Usuários", "Comercial"]);
  await user.click(areaButton("Comercial"));
  expect(menuItems()).toEqual(["Gerenciamento", "Comercial", "Clientes"]);
});

const isOpen = (name: string) =>
  areaButton(name).getAttribute("aria-expanded") === "true";

// #145-T13
test("opens one area at a time", async () => {
  const user = await openMenu();

  expect(["Gerenciamento", "Comercial", "Financeiro"].map(isOpen)).toEqual([
    false,
    false,
    false,
  ]);
  await user.click(areaButton("Gerenciamento"));
  await user.click(areaButton("Comercial"));
  expect(isOpen("Gerenciamento")).toBe(false);
  expect(isOpen("Comercial")).toBe(true);
  await user.click(areaButton("Comercial"));
  expect(isOpen("Comercial")).toBe(false);
});

// #145-T14
test("tells whoever has no screen at all", async () => {
  await openMenu({});

  expect(
    screen.getByText(
      "Você ainda não tem acesso a nenhuma tela. Fale com o responsável pelo sistema.",
    ),
  ).toBeDefined();
  expect(within(menuNav()).queryAllByRole("button")).toHaveLength(0);
  expect(screen.queryByRole("searchbox")).toBeNull();
});

// #145-T15
test("welcomes the person on the home screen", async () => {
  await openMenu();

  expect(title()).toBe("Olá, Ana");
  expect(
    screen.getByText("Escolha uma tela no menu para começar."),
  ).toBeDefined();
});

const searchField = () =>
  screen.getByRole("searchbox", { name: "Buscar tela" });

// #145-T16
test("searches screens ignoring accents and case", async () => {
  const user = await openMenu();

  await user.type(searchField(), "VEICULOS");

  expect(menuItems()).toEqual(["Gerenciamento", "Veículos"]);
  expect(isOpen("Gerenciamento")).toBe(true);
});

// #145-T17
test("shows every screen of the area searched", async () => {
  const user = await openMenu({
    "comercial/clientes": "leitor",
    "comercial/renovacoes": "leitor",
    "gerenciamento/usuarios": "leitor",
  });

  await user.type(searchField(), "comercial");

  expect(menuItems()).toEqual(["Comercial", "Clientes", "Renovações"]);
});

// #145-T18
test("leaves denied screens out of the search", async () => {
  const user = await openMenu({ "comercial/clientes": "leitor" });

  await user.type(searchField(), "veículos");

  expect(menuItems()).toEqual([]);
  expect(
    within(menuNav()).getByText(
      "Nenhuma tela encontrada para “veículos”. Confira a escrita ou apague a busca.",
    ),
  ).toBeDefined();
});

// #145-T19
test("goes back to the menu as it was when the search is cleared", async () => {
  const user = await openMenu();
  await user.click(areaButton("Financeiro"));

  await user.type(searchField(), "clientes");
  await user.clear(searchField());

  expect(["Gerenciamento", "Comercial", "Financeiro"].map(isOpen)).toEqual([
    false,
    false,
    true,
  ]);
});

// #145-T20
test("opens the first result of the search with Enter", async () => {
  const user = await openMenu();

  await user.type(searchField(), "{Enter}");
  expect(title()).toBe("Olá, Ana");

  await user.type(searchField(), "clientes{Enter}");

  expect(title()).toBe("Clientes");
  expect((searchField() as HTMLInputElement).value).toBe("");
  expect(isOpen("Comercial")).toBe(true);
});

// #145-T21
test("opens the area clicked during a search", async () => {
  const user = await openMenu();
  await user.click(areaButton("Financeiro"));
  await user.type(searchField(), "a");

  await user.click(areaButton("Comercial"));

  expect((searchField() as HTMLInputElement).value).toBe("");
  expect(["Gerenciamento", "Comercial", "Financeiro"].map(isOpen)).toEqual([
    false,
    true,
    false,
  ]);
});

const screenButton = (name: string) =>
  within(menuNav()).getByRole("button", { name });

// #145-T22
test("opens the screens of the menu", async () => {
  const user = await openMenu();

  await user.click(areaButton("Comercial"));
  await user.click(screenButton("Clientes"));

  expect(title()).toBe("Clientes");
  expect(screen.getByText("Área: Comercial")).toBeDefined();
  expect(screen.getByText("Tela em construção")).toBeDefined();
  expect(
    screen.getByText(
      "Esta tela ainda não tem conteúdo. Ela já está no lugar certo do menu e será preenchida nas próximas etapas.",
    ),
  ).toBeDefined();

  await user.click(screenButton("Renovações"));

  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Renovações" }),
  );
  expect(screenButton("Renovações").getAttribute("aria-current")).toBe("page");
  expect(screenButton("Clientes").getAttribute("aria-current")).toBeNull();
});

const themeButton = () =>
  screen.getByRole("button", { name: /^Mudar para tema/ });

// #145-T23
test.each([
  ["no choice", null],
  ["an unknown value", "azul"],
])("follows the device theme with %s", async (_, stored) => {
  fakeDevice({ dark: true });
  if (stored) localStorage.setItem("control-service:theme", stored);

  await openMenu();

  expect(themeButton().getAttribute("aria-label")).toBe(
    "Mudar para tema claro",
  );
  expect(document.documentElement.getAttribute("data-theme")).toBeNull();
});

// #145-T24
test("changes the theme and keeps the choice", async () => {
  const user = await openMenu();

  await user.click(themeButton());

  expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  expect(localStorage.getItem("control-service:theme")).toBe("dark");
  expect(themeButton().getAttribute("aria-label")).toBe(
    "Mudar para tema claro",
  );
});

// #145-T25
test("applies the chosen theme on the sign-in screen", async () => {
  localStorage.setItem("control-service:theme", "dark");
  fakeApi(sessionExpired);

  render(<App />);
  await screen.findByRole("heading", { name: "Entrar" });

  expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
});

const menuButton = () => screen.getByRole("button", { name: "Menu" });

const queryMenu = () =>
  screen.queryByRole("navigation", { name: "Menu principal" });

const hiddenPreference = () =>
  localStorage.getItem("control-service:sidebar-hidden");

const expanded = () => menuButton().getAttribute("aria-expanded");

// #145-T26
test("hides and shows the menu on a computer", async () => {
  const user = await openMenu();
  expect(expanded()).toBe("true");

  await user.click(menuButton());

  expect(queryMenu()).toBeNull();
  expect(expanded()).toBe("false");
  expect(hiddenPreference()).toBe("true");

  await user.click(menuButton());

  expect(queryMenu()).not.toBeNull();
  expect(expanded()).toBe("true");
  expect(hiddenPreference()).toBe("false");
});

// #145-T27
test("opens with the menu hidden when that was the choice", async () => {
  localStorage.setItem("control-service:sidebar-hidden", "true");
  fakeApi(session());

  await openSystem();
  await screen.findByRole("button", { name: "Menu" });

  expect(queryMenu()).toBeNull();
  expect(expanded()).toBe("false");
});

// #145-T28
test("opens the menu over the content on a narrow screen", async () => {
  fakeDevice({ narrow: true });
  fakeApi(session());
  const user = userEvent.setup();
  await openSystem();
  await screen.findByRole("button", { name: "Menu" });
  expect(queryMenu()).toBeNull();

  await user.click(menuButton());
  await user.click(areaButton("Comercial"));
  await user.click(screenButton("Clientes"));

  expect(queryMenu()).toBeNull();
  expect(expanded()).toBe("false");
  expect(hiddenPreference()).toBeNull();
});

// #145-T06
test("shows the name and the menu of who signs in later on the same page", async () => {
  fakeApi(session(), noContent, session("bruno"));
  fakeRead(
    "/api/v1/me",
    json(200, me("Ana Souza", { "gerenciamento/usuarios": "leitor" })),
    json(200, me("Bruno Lima", { "comercial/clientes": "leitor" }, "bruno")),
  );
  const user = userEvent.setup();
  await openSystem();

  await user.click(screen.getByRole("button", { name: "Sair" }));
  await user.type(await screen.findByLabelText("Login"), "bruno.lima");
  await user.type(screen.getByLabelText("Senha"), "senha-de-teste{Enter}");

  expect(await screen.findByText("Bruno Lima")).toBeDefined();
  expect(menuItems()).toEqual(["Comercial"]);
  expect(screen.queryByText("Ana Souza")).toBeNull();
});

// #145-T31
test("renews only once when both menu requests find the token expired", async () => {
  const requests = fakeApi(session(), session());
  const renewals = () =>
    requests.filter((request) => request.url === "/api/v1/auth/refresh");
  // This answer only arrives after the other request has already renewed the token.
  const lateExpired = async () => {
    await vi.waitFor(() => expect(renewals()).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 20));
    return sessionExpired();
  };
  fakeRead("/api/v1/me", sessionExpired, json(200, me()));
  fakeRead("/api/v1/screens", lateExpired, json(200, catalog));

  await openSystem();
  await screen.findByRole("banner");

  // One when the page opens and one for the two expired requests.
  expect(renewals()).toHaveLength(2);
});
