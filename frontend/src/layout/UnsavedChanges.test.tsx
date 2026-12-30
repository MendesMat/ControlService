import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import {
  fakeApi,
  fakeRead,
  json,
  networkFailure,
  noAnswerYet,
  noContent,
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

const profilesUrl = "/api/v1/permission-profiles";
const signOutUrl = "/api/v1/auth/sign-out";

type Answer = Parameters<typeof fakeRead>[1];

/** Opens the form of a new profile; the answers are of what is not a GET, in order. */
async function openForm(...answers: Answer[]) {
  history.replaceState(null, "", "#/gerenciamento/permissoes/novo");
  const requests = fakeApi(session(), ...answers);
  fakeRead(profilesUrl, json(200, []));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByLabelText("Nome do perfil");
  return { user, requests };
}

const tabNames = () =>
  screen.queryAllByRole("tab").map((tab) => tab.textContent);

const panel = () => screen.getByRole("tabpanel");

const nameField = () =>
  within(panel()).getByLabelText<HTMLInputElement>("Nome do perfil");

const descriptionField = () =>
  within(panel()).getByLabelText<HTMLInputElement>("Descrição (opcional)");

const levelOf = (screenName: string, level: string) =>
  within(
    within(panel()).getByRole("group", { name: screenName }),
  ).getByRole<HTMLInputElement>("radio", { name: level });

const button = (name: string) => screen.getByRole("button", { name });

const click = (user: UserEvent, name: string) => user.click(button(name));

const menuButton = (name: string) =>
  within(screen.getByRole("navigation", { name: "Menu principal" })).getByRole(
    "button",
    { name },
  );

/** Opens one more tab of Permissões, with the list, and leaves it active. */
async function openListTab(user: UserEvent) {
  const area = menuButton("Gerenciamento");
  if (area.getAttribute("aria-expanded") === "false") await user.click(area);
  await user.click(menuButton("Permissões"));
}

// #148-T01
test("marks the tab when the person types", async () => {
  const { user } = await openForm();
  await openListTab(user);
  await user.click(screen.getByRole("tab", { name: "Novo perfil" }));

  await user.type(nameField(), "Vendedor");

  expect(tabNames()).toEqual(["Novo perfil (não salvo)", "Permissões"]);
});

// #148-T02
test("marks the tab when only a level changes", async () => {
  const { user } = await openForm();

  await user.click(levelOf("Clientes", "Leitor"));

  expect(tabNames()).toEqual(["Novo perfil (não salvo)"]);
});

const askTitle = "Descartar as alterações?";
const closeButton = (name = "Novo perfil") => button(`Fechar aba ${name}`);

// #148-T03
test("removes the mark when the form goes back to how it opened", async () => {
  const { user } = await openForm();
  await user.type(nameField(), "Vendedor");
  await user.type(descriptionField(), "Comercial");
  await user.click(levelOf("Clientes", "Leitor"));

  await user.clear(nameField());
  await user.clear(descriptionField());
  await user.click(levelOf("Clientes", "Negado"));

  expect(tabNames()).toEqual(["Novo perfil"]);
  await user.click(closeButton());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
});

// #148-T24
test("marks the tab when only the description changes", async () => {
  const { user } = await openForm();

  await user.type(descriptionField(), "Comercial");

  expect(tabNames()).toEqual(["Novo perfil (não salvo)"]);
});
