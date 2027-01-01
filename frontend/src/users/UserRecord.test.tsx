import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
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

/** An answer that arrives only when the test says so. */
function heldAnswer() {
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

const newTabGestures: [string, (actor: UserEvent, link: Element) => unknown][] =
  [
    [
      "Ctrl",
      async (actor, link) => {
        await actor.keyboard("{Control>}");
        await actor.click(link);
        await actor.keyboard("{/Control}");
      },
    ],
    [
      "Shift",
      async (actor, link) => {
        await actor.keyboard("{Shift>}");
        await actor.click(link);
        await actor.keyboard("{/Shift}");
      },
    ],
    [
      "the middle button",
      (actor, link) => actor.pointer({ keys: "[MouseMiddle]", target: link }),
    ],
  ];

// #151-T02
test.each(newTabGestures)(
  "opens the user in another tab with %s",
  async (_, gesture) => {
    const { actor } = await openUsers();

    await gesture(actor, await findLink("Bruno Lima"));

    await findBox("Vendedor");
    expect(tabNames()).toEqual(["Usuários", "Bruno Lima"]);
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe(
      "Bruno Lima",
    );
  },
);

// #151-T03
test("opens the user by its address", async () => {
  await openUsers({ address: brunoAddress });

  await findBox("Vendedor");

  expect(tabNames()).toEqual(["Bruno Lima"]);
  expect(field("Nome completo").value).toBe("Bruno Alves Lima");
});

const noAnswerText =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

// #151-T05
test("offers to try again when the user is not read", async () => {
  const held = heldAnswer();
  const { actor, requests } = await openUsers({
    address: brunoAddress,
    reads: [held.answer, json(200, record())],
  });

  expect(tabNames()).toEqual(["Usuário"]);
  expect(heading("Usuário")).toBeDefined();
  expect(screen.getByText("Carregando…")).toBeDefined();

  // The tab may show before the user is asked for.
  await waitFor(() =>
    expect(requests.some(({ url }) => url === brunoUrl)).toBe(true),
  );
  await held.arrive(networkFailure);
  expect(screen.getByRole("alert").textContent).toBe(noAnswerText);
  expect(tabNames()).toEqual(["Usuário"]);
  expect(
    screen.getByRole("button", { name: "Voltar para a lista" }),
  ).toBeDefined();

  await actor.click(screen.getByRole("button", { name: "Tentar de novo" }));

  await findBox("Vendedor");
  expect(tabNames()).toEqual(["Bruno Lima"]);
});

// #151-T06
test("says that the user does not exist", async () => {
  const notFound = json(404, {
    code: "not_found",
    message: "Registro não encontrado.",
  });
  const { actor } = await openUsers({
    address: brunoAddress,
    reads: [notFound],
  });

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Registro não encontrado.",
  );
  expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();

  await actor.click(
    screen.getByRole("button", { name: "Voltar para a lista" }),
  );

  expect(heading("Usuários")).toBeDefined();
});

const openRecord = async (opening: Opening = {}) => {
  const opened = await openUsers({ address: brunoAddress, ...opening });
  await findBox("Vendedor");
  return opened;
};

const admin = record({
  displayName: "Admin",
  fullName: "Administrador do sistema",
  login: "admin",
  isSystem: true,
});

// #151-T07
test.each([
  [{}, "Situação: Ativo"],
  [
    {
      status: "inactive",
      deactivatedAt: "2026-09-21T01:41:00Z",
      deactivatedByName: "Ana Souza",
    },
    "Situação: Desativado por Ana Souza em 20/09/2026 às 22:41",
  ],
])("shows the status of the account: %s", async (changes, status) => {
  await openRecord({ reads: [json(200, record(changes))] });

  expect(screen.getByText(status)).toBeDefined();
});

const buttons = () =>
  ["Salvar usuário", "Cancelar", "Voltar para a lista"].filter((name) =>
    screen.queryByRole("button", { name }),
  );

// #151-T08
test.each([
  ["leitor", ["Voltar para a lista"]],
  ["editor", ["Salvar usuário", "Cancelar"]],
  ["gerenciador", ["Salvar usuário", "Cancelar"]],
])("offers the buttons of the level: %s", async (level, offered) => {
  await openRecord({ level });

  expect(buttons()).toEqual(offered);
});

const readerNotice =
  "Você pode consultar este cadastro, mas não alterar. Para mudar alguma informação, fale com quem tem acesso de Editor nesta tela.";

const fieldsOfTheRecord = [
  ["Nome completo", "Bruno Alves Lima"],
  ["Nome de exibição", "Bruno Lima"],
  ["CPF (opcional)", "529.982.247-25"],
  ["RG (opcional)", "12.345.678-9"],
  ["Data de nascimento (opcional)", "17/04/1990"],
  ["Tipo sanguíneo (opcional)", "O+"],
  ["Login", "bruno.lima"],
  ["E-mail (opcional)", "bruno.lima@example.com"],
  ["Telefone", "(21) 98765-4321"],
  ["CEP", "20040-020"],
  ["Rua", "Rua da Assembleia"],
  ["Número", "10"],
  ["Complemento", "sala 501"],
  ["Bairro", "Centro"],
  ["Cidade", "Rio de Janeiro"],
  ["Nome do contato", "Marcos Lima"],
  ["Parentesco", "irmão"],
  ["Telefone do contato", "(21) 99876-5432"],
];

const helpTexts = [
  /É como a pessoa aparece/,
  /Usado para entrar no sistema/,
  /Só para contato/,
];

function expectOnlyToBeSeen() {
  for (const [name, value] of fieldsOfTheRecord) {
    expect(field(name).value).toBe(value);
    expect(field(name).disabled).toBe(true);
  }
  for (const name of ["Financeiro", "Gerente", "Vendedor"]) {
    expect(box(name).disabled).toBe(true);
  }
  for (const help of helpTexts) expect(screen.queryByText(help)).toBeNull();
  expect(screen.queryByRole("link", { name: "Permissões" })).toBeNull();
}

// #151-T09
test("lets someone who only reads see the record", async () => {
  await openRecord({ level: "leitor" });

  expect(screen.getByText(readerNotice)).toBeDefined();
  expectOnlyToBeSeen();
});

const adminMessage =
  "O usuário Admin é do sistema e não pode ser alterado nem desativado.";

// #151-T10
test.each(["gerenciador", "leitor"])(
  "protects the Admin from: %s",
  async (level) => {
    await openRecord({ level, reads: [json(200, admin)] });

    expect(screen.getByText(adminMessage)).toBeDefined();
    expect(screen.queryByText(readerNotice)).toBeNull();
    for (const input of screen.getAllByRole("checkbox")) {
      expect((input as HTMLInputElement).disabled).toBe(true);
    }
    expect(field("Nome completo").disabled).toBe(true);
    expect(field("Tipo sanguíneo (opcional)").disabled).toBe(true);
    expect(buttons()).toEqual(["Voltar para a lista"]);
  },
);

const puts = (requests: SentRequest[]) =>
  requests.filter(({ method }) => method === "PUT");

const saved = (changes: Record<string, unknown> = {}) =>
  json(200, record(changes));

const save = (actor: UserEvent) =>
  actor.click(screen.getByRole("button", { name: "Salvar usuário" }));

const replace = async (actor: UserEvent, name: string, value: string) => {
  await actor.clear(field(name));
  await actor.type(field(name), value);
};

// #151-T11
test("saves the changes with the version that was read", async () => {
  const { actor, requests } = await openRecord({
    answers: [saved({ displayName: "Bruno Alves" })],
  });
  const menuReads = () =>
    requests.filter(({ url }) => url === "/api/v1/me").length;
  const readBefore = menuReads();

  await replace(actor, "Nome de exibição", "Bruno Alves");
  await save(actor);

  expect(
    await screen.findByText("Cadastro de Bruno Alves salvo."),
  ).toBeDefined();
  expect(heading("Usuários")).toBeDefined();
  expect(puts(requests)).toHaveLength(1);
  const [{ url, headers, body }] = puts(requests);
  expect(url).toBe(brunoUrl);
  expect(headers.get("If-Match")).toBe('"742"');
  expect(body).toEqual({
    login: "bruno.lima",
    email: "bruno.lima@example.com",
    fullName: "Bruno Alves Lima",
    displayName: "Bruno Alves",
    cpf: "52998224725",
    rg: "12.345.678-9",
    birthDate: "1990-04-17",
    bloodType: "O+",
    phone: "21987654321",
    address: record().address,
    emergencyContact: record().emergencyContact,
    profileIds: ["p-financeiro", "p-vendedor"],
  });
  await waitFor(() => expect(menuReads()).toBeGreaterThan(readBefore));
});

// #151-T12
test("marks the tab only while the record differs from the stored one", async () => {
  const { actor } = await openRecord();
  expect(tabNames()).toEqual(["Bruno Lima"]);

  await actor.click(box("Financeiro"));
  expect(tabNames()).toEqual(["Bruno Lima (não salvo)"]);

  await actor.click(box("Financeiro"));
  expect(tabNames()).toEqual(["Bruno Lima"]);
});

// #151-T13
test("keeps the login when the full name changes", async () => {
  const { actor, requests } = await openRecord();

  await replace(actor, "Nome completo", "Bruno Souza");
  await act(() => new Promise((done) => setTimeout(done, 400)));

  expect(
    requests.filter(({ url }) => url === "/api/v1/users/login-suggestion"),
  ).toEqual([]);
  expect(field("Login").value).toBe("bruno.lima");
});

const uncheckAll = async (actor: UserEvent) => {
  await actor.click(box("Financeiro"));
  await actor.click(box("Vendedor"));
};

// #151-T14
test("asks before saving an active user without a profile", async () => {
  const { actor, requests } = await openRecord({ answers: [saved()] });

  await uncheckAll(actor);
  await save(actor);

  expect(
    screen.getByRole("dialog", { name: "Salvar sem nenhum perfil?" }),
  ).toBeDefined();
  expect(puts(requests)).toEqual([]);

  await actor.click(screen.getByRole("button", { name: "Salvar sem perfil" }));

  await screen.findByText("Cadastro de Bruno Lima salvo.");
  expect(puts(requests)).toHaveLength(1);
});

// #151-T14
test("saves a deactivated user without a profile at once", async () => {
  const { actor, requests } = await openRecord({
    reads: [
      json(
        200,
        record({
          status: "inactive",
          deactivatedAt: "2026-09-21T01:41:00Z",
          deactivatedByName: "Ana Souza",
        }),
      ),
    ],
    answers: [saved()],
  });

  await uncheckAll(actor);
  await save(actor);

  await screen.findByText("Cadastro de Bruno Lima salvo.");
  expect(puts(requests)).toMatchObject([{ body: { profileIds: [] } }]);
});

// #151-T15
test("keeps the profiles when the options are not read", async () => {
  const { actor, requests } = await openUsers({
    address: brunoAddress,
    answers: [saved()],
  });
  fakeRead(profilesUrl, networkFailure);
  await screen.findByDisplayValue("Bruno Alves Lima");

  await save(actor);

  await screen.findByText("Cadastro de Bruno Lima salvo.");
  expect(puts(requests)).toMatchObject([
    { body: { profileIds: ["p-financeiro", "p-vendedor"] } },
  ]);
});

const createdLine = "Criado por Admin em 12/09/2026 às 09:58";
const changedLine = "Última alteração por Ana Souza em 20/09/2026 às 14:41";

// #151-T16
test("shows who created and who changed the record", async () => {
  await openRecord();

  expect(screen.getByText(createdLine)).toBeDefined();
  expect(screen.getByText(changedLine)).toBeDefined();
});

// #151-T16
test("has no authorship in a new record", async () => {
  await openUsers({ address: `${listAddress}/novo` });

  await findBox("Vendedor");

  expect(screen.queryByText(/Criado por/)).toBeNull();
});

const conflictMessage =
  "Este cadastro foi alterado por Bruno Lima enquanto você editava. Recarregue para ver a versão atual.";
const conflict = json(409, {
  code: "concurrency_conflict",
  message: conflictMessage,
});

const saveIntoConflict = async (...answers: Answer[]) => {
  const opened = await openRecord({
    answers: [conflict, ...answers],
    reads: [
      json(200, record()),
      json(200, record({ displayName: "Bruno Souza", version: "800" })),
    ],
  });
  await replace(opened.actor, "Nome de exibição", "Bruno Alves");
  await save(opened.actor);
  await screen.findByRole("dialog", {
    name: "Outra pessoa alterou este cadastro",
  });
  return opened;
};

// #151-T17
test("warns that someone else changed the user", async () => {
  const { actor } = await saveIntoConflict();

  expect(within(screen.getByRole("dialog")).getByText(conflictMessage));
  await actor.click(screen.getByRole("button", { name: "Continuar aqui" }));

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(field("Nome de exibição").value).toBe("Bruno Alves");
  expect(tabNames()).toEqual(["Bruno Lima (não salvo)"]);
});

// #151-T18
test("shows the current version when reloading", async () => {
  const { actor, requests } = await saveIntoConflict(saved());

  await actor.click(screen.getByRole("button", { name: "Recarregar" }));

  await findBox("Vendedor");
  expect(field("Nome de exibição").value).toBe("Bruno Souza");
  expect(tabNames()).toEqual(["Bruno Souza"]);

  await save(actor);

  await screen.findByText("Cadastro de Bruno Lima salvo.");
  expect(puts(requests)[1].headers.get("If-Match")).toBe('"800"');
});

const openListTab = (actor: UserEvent) =>
  actor.click(screen.getByRole("tab", { name: "Usuários" }));

const openRecordBesideTheList = async (opening: Opening = {}) => {
  const opened = await openUsers(opening);
  await opened.actor.pointer({
    keys: "[MouseMiddle]",
    target: await findLink("Bruno Lima"),
  });
  await findBox("Vendedor");
  return opened;
};

// #151-T21
test("keeps the level of when the record was opened", async () => {
  const forbidden = json(403, {
    code: "forbidden",
    message: "Sem permissão.",
  });
  const { actor } = await openRecord({ answers: [forbidden] });
  fakeRead(
    "/api/v1/me",
    json(
      200,
      me("Ana Souza", {
        "gerenciamento/usuarios": "leitor",
        "comercial/clientes": "leitor",
      }),
    ),
  );

  await save(actor);

  // The menu was read again, with the new levels.
  await screen.findByRole("button", { name: "Comercial" });
  expect(field("Nome completo").disabled).toBe(false);
  expect(buttons()).toEqual(["Salvar usuário", "Cancelar"]);
});

// #151-T22
test("does not count a profile deleted by someone else as a change", async () => {
  const { actor } = await openRecordBesideTheList();
  fakeRead(profilesUrl, json(200, profiles.slice(0, 2)));

  await openListTab(actor);
  await actor.click(screen.getByRole("tab", { name: "Bruno Lima" }));

  await waitFor(() =>
    expect(screen.queryByRole("checkbox", { name: /Vendedor/ })).toBeNull(),
  );
  expect(tabNames()).toEqual(["Usuários", "Bruno Lima"]);
});

// #151-T23
test("warns of a conflict only in the tab of the user", async () => {
  const held = heldAnswer();
  const { actor, requests } = await openRecordBesideTheList({
    answers: [held.answer],
  });
  await replace(actor, "Nome de exibição", "Bruno Alves");
  await save(actor);
  await waitFor(() => expect(puts(requests)).toHaveLength(1));
  await openListTab(actor);

  await held.arrive(conflict);

  // A modal opened in a hidden panel would block the page with nothing to see.
  expect(document.querySelector("dialog")).toBeNull();
  await actor.click(screen.getByRole("tab", { name: /Bruno Lima/ }));
  expect(
    screen.getByRole("dialog", { name: "Outra pessoa alterou este cadastro" }),
  ).toBeDefined();
});
