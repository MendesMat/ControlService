import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import { type Answer, fakeApi, fakeRead, json } from "../testing/fakeApi";
import { fakeDevice } from "../testing/fakeDevice";
import { fakeLocks } from "../testing/fakeLocks";
import { me } from "../testing/menu";
import { session } from "../testing/system";

beforeEach(() => {
  fakeLocks();
  fakeDevice();
  localStorage.clear();
});

const listAddress = "#/gerenciamento/usuarios";
const profilesUrl = "/api/v1/permission-profiles";
const searchUrl = "/api/v1/users/search";
const brunoId = "0192f1a3-9e2b-7c4d-8a1f-3b5c7d9e1f20";
const brunoUrl = `/api/v1/users/${brunoId}`;
const brunoAddress = `${listAddress}/${brunoId}`;

const profile = (id: string, name: string) => ({
  id,
  name,
  description: "",
  isSystem: false,
});

const profiles = [
  profile("p-financeiro", "Financeiro"),
  profile("p-gerente", "Gerente"),
  profile("p-vendedor", "Vendedor"),
];

const record = (changes: Record<string, unknown> = {}) => ({
  id: brunoId,
  login: "bruno.lima",
  email: "bruno.lima@example.com",
  status: "active",
  isSystem: false,
  deactivatedAt: "",
  deactivatedByName: "",
  fullName: "Bruno Alves Lima",
  displayName: "Bruno Lima",
  cpf: "52998224725",
  rg: "12.345.678-9",
  birthDate: "1990-04-17",
  bloodType: "O+",
  phone: "21987654321",
  address: {
    cep: "20040020",
    street: "Rua da Assembleia",
    number: "10",
    complement: "sala 501",
    district: "Centro",
    city: "Rio de Janeiro",
  },
  emergencyContact: {
    name: "Marcos Lima",
    relationship: "irmão",
    phone: "21998765432",
  },
  profileIds: ["p-financeiro", "p-vendedor"],
  createdAt: "2026-09-12T12:58:00Z",
  createdByName: "Admin",
  updatedAt: "2026-09-20T17:41:00Z",
  updatedByName: "Ana Souza",
  version: "742",
  ...changes,
});

const summary = {
  id: brunoId,
  login: "bruno.lima",
  displayName: "Bruno Lima",
  fullName: "Bruno Alves Lima",
  status: "active",
  isSystem: false,
  profileNames: ["Financeiro", "Vendedor"],
};

type Opening = {
  address?: string;
  level?: string;
  /** What reading the user answers, in order. */
  reads?: Answer[];
  /** The answers to what is sent, in order. */
  answers?: Answer[];
};

async function openUsers({
  address = listAddress,
  level = "editor",
  reads = [json(200, record())],
  answers = [],
}: Opening = {}) {
  history.replaceState(null, "", address);
  const requests = fakeApi(session(), ...answers);
  fakeRead(
    "/api/v1/me",
    json(200, me("Ana Souza", { "gerenciamento/usuarios": level })),
  );
  fakeRead(
    searchUrl,
    json(200, { items: [summary], page: 1, pageSize: 10, totalCount: 1 }),
  );
  fakeRead(profilesUrl, json(200, profiles));
  fakeRead(brunoUrl, ...reads);
  const actor = userEvent.setup();
  render(<App />);
  await screen.findByRole("tab");
  return { actor, requests };
}

const tabNames = () =>
  screen.queryAllByRole("tab").map((tab) => tab.textContent);

const heading = (name: string) =>
  screen.getByRole("heading", { level: 1, name });

const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

const box = (name: string) =>
  screen.getByRole<HTMLInputElement>("checkbox", { name: new RegExp(name) });

const findBox = (name: string) =>
  screen.findByRole("checkbox", { name: new RegExp(name) });

const findLink = (name: string) => screen.findByRole("link", { name });

// #151-T01
test("opens the user in the same tab from the list", async () => {
  const { actor } = await openUsers();

  await actor.click(await findLink("Bruno Lima"));

  await findBox("Vendedor");
  expect(tabNames()).toEqual(["Bruno Lima"]);
  expect(location.hash).toBe(brunoAddress);
  expect(document.activeElement).toBe(heading("Bruno Lima"));
  expect(field("CPF (opcional)").value).toBe("529.982.247-25");
  expect(field("Data de nascimento (opcional)").value).toBe("17/04/1990");
  expect(field("Telefone").value).toBe("(21) 98765-4321");
  expect(field("CEP").value).toBe("20040-020");
  expect(field("Tipo sanguíneo (opcional)").value).toBe("O+");
  expect(box("Financeiro").checked).toBe(true);
  expect(box("Vendedor").checked).toBe(true);
  expect(box("Gerente").checked).toBe(false);
  expect(screen.queryByLabelText("Senha temporária")).toBeNull();
});
