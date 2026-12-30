import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import {
  fakeApi,
  fakeRead,
  json,
  networkFailure,
  noContent,
} from "../testing/fakeApi";
import { fakeDevice } from "../testing/fakeDevice";
import { fakeLocks } from "../testing/fakeLocks";
import { me } from "../testing/menu";
import {
  areaButton,
  openMenu,
  screenButton,
  session,
  title,
} from "../testing/system";

beforeEach(() => {
  fakeLocks();
  fakeDevice();
  localStorage.clear();
});

const areas: Record<string, string> = {
  Veículos: "Gerenciamento",
  Clientes: "Comercial",
  Renovações: "Comercial",
  "Contas a Pagar": "Financeiro",
};

/** Chooses the screen in the menu, opening its area first when it is closed. */
async function choose(user: UserEvent, name: string) {
  const area = areaButton(areas[name]);
  if (area.getAttribute("aria-expanded") === "false") await user.click(area);
  await user.click(screenButton(name));
}

const queryTabBar = () =>
  screen.queryByRole("tablist", { name: "Abas abertas" });

const tabs = () => screen.queryAllByRole("tab");

const tabNames = () => tabs().map((tab) => tab.textContent);

const selectedTab = () => screen.getByRole("tab", { selected: true });

const panel = () => screen.getByRole("tabpanel");

// #146-T01
test("opens a tab when a screen is chosen in the menu", async () => {
  const user = await openMenu();
  expect(queryTabBar()).toBeNull();

  await choose(user, "Clientes");

  expect(queryTabBar()).not.toBeNull();
  expect(tabNames()).toEqual(["Clientes"]);
  expect(selectedTab().textContent).toBe("Clientes");
  expect(within(panel()).getByText("Tela em construção")).toBeDefined();
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Clientes" }),
  );
});

// #146-T02
test("opens another tab of the same screen", async () => {
  const user = await openMenu();

  await choose(user, "Clientes");
  await choose(user, "Clientes");

  expect(tabNames()).toEqual(["Clientes", "Clientes"]);
  expect(selectedTab()).toBe(tabs()[1]);
});

// #146-T03
test("keeps the content when switching tabs", async () => {
  const user = await openMenu();
  await choose(user, "Clientes");
  const content = () => within(panel()).getByText("Tela em construção");
  const clients = content();
  await choose(user, "Veículos");

  await user.click(screen.getByRole("tab", { name: "Clientes" }));

  expect(content()).toBe(clients);
  expect(screen.queryByRole("heading", { name: "Veículos" })).toBeNull();
  await user.click(areaButton("Comercial"));
  expect(screenButton("Clientes").getAttribute("aria-current")).toBe("page");
  await user.click(areaButton("Gerenciamento"));
  expect(screenButton("Veículos").getAttribute("aria-current")).toBeNull();
});

const closeTab = (user: UserEvent, index: number) =>
  user.click(screen.getAllByRole("button", { name: /^Fechar aba / })[index]);

/** Opens the system with a tab for each of the screens, in order. */
async function openTabs(...names: string[]) {
  const user = await openMenu();
  for (const name of names) await choose(user, name);
  return user;
}

const isSelectedWithFocus = (name: string) => {
  expect(selectedTab().textContent).toBe(name);
  expect(document.activeElement).toBe(selectedTab());
};

// #146-T04
test("opens the neighbor tab when the active one is closed", async () => {
  const user = await openTabs("Clientes", "Veículos", "Renovações");
  await user.click(screen.getByRole("tab", { name: "Veículos" }));

  expect(
    screen.getByRole("button", { name: "Fechar aba Veículos" }),
  ).toBeDefined();
  await closeTab(user, 1);

  expect(tabNames()).toEqual(["Clientes", "Renovações"]);
  isSelectedWithFocus("Renovações");

  await closeTab(user, 1);

  isSelectedWithFocus("Clientes");
});

// #146-T05
test("keeps the active tab when another one is closed", async () => {
  const user = await openTabs("Clientes", "Veículos", "Renovações");

  await closeTab(user, 0);

  expect(tabNames()).toEqual(["Veículos", "Renovações"]);
  isSelectedWithFocus("Renovações");
});

// #146-T06
test("goes back to the home screen when the last tab is closed", async () => {
  const user = await openTabs("Clientes");

  await closeTab(user, 0);

  expect(queryTabBar()).toBeNull();
  expect(screen.queryByRole("tabpanel")).toBeNull();
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Olá, Ana" }),
  );
  expect(title()).toBe("Olá, Ana");
});

const limitMessage =
  "Você já tem 15 abas abertas. Feche alguma que não esteja usando para abrir outra.";

/** Opens the system with 15 tabs of Clientes. */
async function openFifteenTabs() {
  const user = await openTabs("Clientes");
  for (let count = 1; count < 15; count += 1) {
    await user.click(screenButton("Clientes"));
  }
  return user;
}

// #146-T07
test("refuses the sixteenth tab", async () => {
  const user = await openFifteenTabs();
  await user.click(tabs()[2]);

  await user.click(screenButton("Clientes"));

  expect(tabs()).toHaveLength(15);
  expect(screen.getByRole("alert").textContent).toBe(limitMessage);
  expect(selectedTab()).toBe(tabs()[2]);
  expect(document.activeElement).toBe(selectedTab());
});

// #146-T08
test("opens another tab after one is closed at the limit", async () => {
  const user = await openFifteenTabs();
  await user.click(screenButton("Clientes"));

  await closeTab(user, 0);
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(screenButton("Renovações"));

  expect(tabs()).toHaveLength(15);
  expect(selectedTab().textContent).toBe("Renovações");
  expect(screen.queryByRole("alert")).toBeNull();
});

// #146-T09
test("switches tabs with the arrows, going around", async () => {
  const user = await openTabs("Clientes", "Veículos", "Renovações");

  await user.click(tabs()[2]);
  await user.keyboard("{ArrowRight}");
  isSelectedWithFocus("Clientes");
  await user.keyboard("{ArrowLeft}");
  isSelectedWithFocus("Renovações");
  await user.keyboard("{ArrowLeft}");
  isSelectedWithFocus("Veículos");
  await user.keyboard("{ArrowRight}");
  isSelectedWithFocus("Renovações");
});

// #146-T10
test("goes to the first and last tabs with Home and End", async () => {
  const user = await openTabs("Clientes", "Veículos", "Renovações");
  await user.click(tabs()[1]);

  await user.keyboard("{Home}");
  isSelectedWithFocus("Clientes");
  await user.keyboard("{End}");
  isSelectedWithFocus("Renovações");
});

// #146-T11
test("closes the tab with Delete", async () => {
  const user = await openTabs("Clientes", "Veículos", "Renovações");
  await user.click(tabs()[1]);

  await user.keyboard("{Delete}");

  expect(tabNames()).toEqual(["Clientes", "Renovações"]);
  isSelectedWithFocus("Renovações");
});

// #146-T12
test("changes the address with the active tab", async () => {
  const user = await openMenu();
  const steps = history.length;

  await choose(user, "Clientes");
  expect(location.hash).toBe("#/comercial/clientes");
  await choose(user, "Contas a Pagar");
  expect(location.hash).toBe("#/financeiro/contas-a-pagar");
  await user.click(tabs()[0]);
  expect(location.hash).toBe("#/comercial/clientes");
  await closeTab(user, 0);
  await closeTab(user, 0);
  expect(location.hash).toBe("#/");
  expect(history.length).toBe(steps);
});

/** Opens the system at an address, with a session already there. */
async function openAt(hash: string, levels?: Record<string, string>) {
  history.replaceState(null, "", hash);
  return openMenu(levels);
}

// #146-T13
test("opens the screen of the address when the session is resumed", async () => {
  await openAt("#/comercial/clientes");

  expect(tabNames()).toEqual(["Clientes"]);
  expect(selectedTab().textContent).toBe("Clientes");
});

// #146-T14
test("opens the screen of the address after signing in", async () => {
  history.replaceState(null, "", "#/comercial/clientes");
  fakeApi(
    json(401, { code: "session_expired", message: "Sua sessão terminou." }),
    session(),
  );
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByLabelText("Login"), "ana.souza");
  expect(title()).toBe("Entrar");
  expect(location.hash).toBe("#/comercial/clientes");

  await user.type(screen.getByLabelText("Senha"), "senha-de-teste{Enter}");

  await screen.findByRole("tab", { name: "Clientes" });
  expect(tabNames()).toEqual(["Clientes"]);
});

/** Changes the address as the person does in the address bar. */
async function goTo(hash: string) {
  await act(async () => {
    const changed = new Promise((resolve) =>
      window.addEventListener("hashchange", resolve, { once: true }),
    );
    location.hash = hash;
    await changed;
  });
}

// #146-T15
test("follows the address changed with the system open", async () => {
  await openTabs("Veículos");

  await goTo("#/comercial/clientes");

  expect(tabNames()).toEqual(["Veículos", "Clientes"]);
  expect(selectedTab().textContent).toBe("Clientes");

  await goTo("#/gerenciamento/veiculos");

  expect(tabNames()).toEqual(["Veículos", "Clientes"]);
  expect(selectedTab().textContent).toBe("Veículos");
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Veículos" }),
  );
});

// #146-T16
test("keeps the active tab when the address goes to the start", async () => {
  await openTabs("Clientes");

  await goTo("#/");

  expect(tabNames()).toEqual(["Clientes"]);
  expect(location.hash).toBe("#/comercial/clientes");
});

const unknownAddress =
  "Esta tela não existe. Confira o endereço ou escolha uma tela no menu.";

// #146-T17
test("warns that the screen of the address does not exist", async () => {
  const user = await openAt("#/comercial/inexistente");

  expect(screen.getByRole("alert").textContent).toBe(unknownAddress);
  expect(queryTabBar()).toBeNull();
  expect(title()).toBe("Olá, Ana");
  // The address changes right after the screen shows.
  await waitFor(() => expect(location.hash).toBe("#/"));

  await choose(user, "Clientes");
  expect(screen.queryByRole("alert")).toBeNull();
  await goTo("#/comercial/inexistente");

  expect(screen.getByRole("alert").textContent).toBe(unknownAddress);
  expect(tabNames()).toEqual(["Clientes"]);
  expect(location.hash).toBe("#/comercial/clientes");
});

// #146-T18
test("warns that the person has no access to the screen of the address", async () => {
  await openAt("#/gerenciamento/veiculos", { "comercial/clientes": "leitor" });

  expect(tabNames()).toEqual(["Veículos"]);
  expect(title()).toBe("Veículos");
  expect(
    within(panel()).getByText(
      "Você não tem acesso a esta tela. Se precisar dela, fale com o responsável pelo sistema.",
    ),
  ).toBeDefined();
  expect(screen.queryByText("Tela em construção")).toBeNull();
});

// #146-T19
test("clears the address on sign-out", async () => {
  fakeApi(session(), noContent, session("bruno"));
  fakeRead(
    "/api/v1/me",
    json(200, me()),
    json(200, me("Bruno Lima", undefined, "bruno")),
  );
  history.replaceState(null, "", "#/comercial/clientes");
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("tab", { name: "Clientes" });

  await user.click(screen.getByRole("button", { name: "Sair" }));
  await screen.findByRole("status");
  expect(location.hash).toBe("#/");
  await user.type(screen.getByLabelText("Login"), "bruno.lima");
  await user.type(screen.getByLabelText("Senha"), "senha-de-teste{Enter}");

  await screen.findByRole("heading", { name: "Olá, Bruno" });
  expect(queryTabBar()).toBeNull();
});

// #146-T20
test("clears the notices when a screen is opened", async () => {
  fakeApi(session("ana", true), session(), networkFailure);
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByLabelText("Senha nova"), "frase-nova-1");
  await user.type(
    screen.getByLabelText("Digite a senha de novo"),
    "frase-nova-1{Enter}",
  );
  await screen.findByText("Senha criada. Tudo pronto para começar.");
  await user.click(await screen.findByRole("button", { name: "Sair" }));
  await screen.findByRole("alert");

  await choose(user, "Clientes");

  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

// #146-T25
test("clears the notices when a tab is switched or closed", async () => {
  fakeApi(session(), networkFailure, networkFailure, networkFailure);
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("button", { name: "Sair" });
  await choose(user, "Clientes");
  await choose(user, "Veículos");

  async function failToSignOut() {
    await user.click(screen.getByRole("button", { name: "Sair" }));
    await screen.findByRole("alert");
  }

  await failToSignOut();
  await user.click(screen.getByRole("tab", { name: "Clientes" }));
  expect(screen.queryByRole("alert")).toBeNull();

  await failToSignOut();
  await goTo("#/gerenciamento/veiculos");
  expect(screen.queryByRole("alert")).toBeNull();

  await failToSignOut();
  await closeTab(user, 0);
  expect(screen.queryByRole("alert")).toBeNull();
});

// #146-T26
test("leaves the shortcuts of the browser alone on a tab", async () => {
  const user = await openTabs("Clientes", "Veículos", "Renovações");
  await user.click(tabs()[1]);

  await user.keyboard("{Alt>}{ArrowLeft}{/Alt}");
  isSelectedWithFocus("Veículos");
  await user.keyboard("{Control>}{Home}{End}{/Control}");
  isSelectedWithFocus("Veículos");
  await user.keyboard("{Meta>}{ArrowLeft}{Delete}{/Meta}");

  isSelectedWithFocus("Veículos");
  expect(tabNames()).toEqual(["Clientes", "Veículos", "Renovações"]);
});
