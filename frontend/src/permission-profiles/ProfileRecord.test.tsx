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
  type SentRequest,
} from "../testing/fakeApi";
import { fakeDevice } from "../testing/fakeDevice";
import { fakeLocks } from "../testing/fakeLocks";
import { catalog, me } from "../testing/menu";
import { session } from "../testing/system";

beforeEach(() => {
  fakeLocks();
  fakeDevice();
  localStorage.clear();
});

const profilesUrl = "/api/v1/permission-profiles";
const listAddress = "#/gerenciamento/permissoes";
const sellerId = "0192f1a2-1b4d-7e8f-a0c3-5d6e7f8a9b0c";
const sellerUrl = `${profilesUrl}/${sellerId}`;
const sellerAddress = `${listAddress}/${sellerId}`;

const screenKeys = catalog.areas.flatMap((area) =>
  area.screens.map((screen) => screen.key),
);

const record = (changes: Record<string, unknown> = {}) => ({
  id: sellerId,
  name: "Vendedor",
  description: "Equipe comercial",
  isSystem: false,
  levels: screenKeys.map((key) => ({
    screen: key,
    level: key === "comercial/clientes" ? "editor" : "negado",
  })),
  createdAt: "2026-09-12T12:58:00Z",
  createdByName: "Admin",
  updatedAt: "2026-09-21T01:41:00Z",
  updatedByName: "Bruno Lima",
  version: "318",
  ...changes,
});

const summaryOf = (id: string, name: string, isSystem = false) => ({
  id,
  name,
  description: "",
  isSystem,
  userCount: 0,
  grantedCount: 1,
  screenCount: 6,
});

const meWith = (level: string) =>
  json(200, me("Ana Souza", { "gerenciamento/permissoes": level }));

/** Opens the system at an address; `answers` answer the requests sent after the session. */
async function openAt(
  hash = listAddress,
  level = "gerenciador",
  ...answers: Parameters<typeof fakeApi>
) {
  history.replaceState(null, "", hash);
  const requests = fakeApi(session(), ...answers);
  fakeRead("/api/v1/me", meWith(level));
  fakeRead(profilesUrl, json(200, [summaryOf(sellerId, "Vendedor")]));
  fakeRead(sellerUrl, json(200, record()));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("tab");
  return { user, requests };
}

const tabNames = () =>
  screen.queryAllByRole("tab").map((tab) => tab.textContent);

const selectedTab = () => screen.getByRole("tab", { selected: true });

const heading = (name: string) =>
  screen.getByRole("heading", { level: 1, name });

const findLink = (name: string) => screen.findByRole("link", { name });

const nameField = () =>
  screen.getByLabelText<HTMLInputElement>("Nome do perfil");

const descriptionField = () =>
  screen.getByLabelText<HTMLInputElement>("Descrição (opcional)");

const levelOf = (screenName: string, level: string) =>
  within(
    screen.getByRole("group", { name: screenName }),
  ).getByRole<HTMLInputElement>("radio", { name: level });

// #149-T01
test("opens the profile in the same tab from the list", async () => {
  const { user } = await openAt();

  await user.click(await findLink("Vendedor"));

  expect(await screen.findByDisplayValue("Vendedor")).toBe(nameField());
  expect(tabNames()).toEqual(["Vendedor"]);
  expect(location.hash).toBe(sellerAddress);
  expect(descriptionField().value).toBe("Equipe comercial");
  expect(levelOf("Clientes", "Editor").checked).toBe(true);
  expect(levelOf("Usuários", "Negado").checked).toBe(true);
  expect(document.activeElement).toBe(heading("Vendedor"));
});
