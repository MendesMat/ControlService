import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { fakeDevice } from "../testing/fakeDevice";
import { fakeLocks } from "../testing/fakeLocks";
import {
  areaButton,
  openMenu,
  screenButton,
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
  const clients = panel();
  await choose(user, "Veículos");

  await user.click(screen.getByRole("tab", { name: "Clientes" }));

  expect(panel()).toBe(clients);
  expect(screen.queryByRole("heading", { name: "Veículos" })).toBeNull();
  expect(screenButton("Clientes").getAttribute("aria-current")).toBe("page");
  await user.click(areaButton("Gerenciamento"));
  expect(screenButton("Veículos").getAttribute("aria-current")).toBeNull();
});
