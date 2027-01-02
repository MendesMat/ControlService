// What the tests of a user record share: the record, the answers and the way in.
import { act, render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { App } from "../App";
import { type Answer, fakeApi, fakeRead, json } from "./fakeApi";
import { me } from "./menu";
import { session } from "./system";

export const listAddress = "#/gerenciamento/usuarios";
export const profilesUrl = "/api/v1/permission-profiles";
export const searchUrl = "/api/v1/users/search";
export const brunoId = "0192f1a3-9e2b-7c4d-8a1f-3b5c7d9e1f20";
export const brunoUrl = `/api/v1/users/${brunoId}`;
export const brunoAddress = `${listAddress}/${brunoId}`;

export const profile = (id: string, name: string) => ({
  id,
  name,
  description: "",
  isSystem: false,
});

export const profiles = [
  profile("p-financeiro", "Financeiro"),
  profile("p-gerente", "Gerente"),
  profile("p-vendedor", "Vendedor"),
];

export const record = (changes: Record<string, unknown> = {}) => ({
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

export const summary = {
  id: brunoId,
  login: "bruno.lima",
  displayName: "Bruno Lima",
  fullName: "Bruno Alves Lima",
  status: "active",
  isSystem: false,
  profileNames: ["Financeiro", "Vendedor"],
};

export type Opening = {
  address?: string;
  level?: string;
  /** The levels on the other screens. */
  otherLevels?: Record<string, string>;
  /** What reading the user answers, in order. */
  reads?: Answer[];
  /** The answers to what is sent, in order. */
  answers?: Answer[];
};

export async function openUsers({
  address = listAddress,
  level = "editor",
  otherLevels = {},
  reads = [json(200, record())],
  answers = [],
}: Opening = {}) {
  history.replaceState(null, "", address);
  const requests = fakeApi(session(), ...answers);
  fakeRead(
    "/api/v1/me",
    json(
      200,
      me("Ana Souza", { ...otherLevels, "gerenciamento/usuarios": level }),
    ),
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

export const tabNames = () =>
  screen.queryAllByRole("tab").map((tab) => tab.textContent);

export const heading = (name: string) =>
  screen.getByRole("heading", { level: 1, name });

export const field = (name: string) =>
  screen.getByLabelText<HTMLInputElement>(name);

export const box = (name: string) =>
  screen.getByRole<HTMLInputElement>("checkbox", { name: new RegExp(name) });

export const findBox = (name: string) =>
  screen.findByRole("checkbox", { name: new RegExp(name) });

export const findLink = (name: string) => screen.findByRole("link", { name });

/** An answer that arrives only when the test says so. */
export function heldAnswer() {
  let resolve: (response: Response) => void;
  let reject: (error: unknown) => void;
  const response = new Promise<Response>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });

  return {
    answer: () => response,
    arrive: async (answer: Answer) => {
      await act(async () => {
        await answer().then(resolve, reject);
      });
    },
  };
}

export const openRecord = async (opening: Opening = {}) => {
  const opened = await openUsers({ address: brunoAddress, ...opening });
  await findBox("Vendedor");
  return opened;
};

export const admin = record({
  displayName: "Admin",
  fullName: "Administrador do sistema",
  login: "admin",
  isSystem: true,
});

export const saved = (changes: Record<string, unknown> = {}) =>
  json(200, record(changes));

export const save = (actor: UserEvent) =>
  actor.click(screen.getByRole("button", { name: "Salvar usuário" }));

export const replace = async (
  actor: UserEvent,
  name: string,
  value: string,
) => {
  await actor.clear(field(name));
  await actor.type(field(name), value);
};

export const conflictMessage =
  "Este cadastro foi alterado por Bruno Lima enquanto você editava. Recarregue para ver a versão atual.";
export const conflict = json(409, {
  code: "concurrency_conflict",
  message: conflictMessage,
});
