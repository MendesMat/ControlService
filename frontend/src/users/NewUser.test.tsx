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
  noAnswerYet,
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

const emptyPage = json(200, {
  items: [],
  page: 1,
  pageSize: 10,
  totalCount: 0,
});

type Opening = {
  address?: string;
  /** The levels on Usuários and Permissões. */
  level?: string;
  profilesLevel?: string;
  /** The answers to what is sent, in order. */
  answers?: Answer[];
};

async function openUsers({
  address = listAddress,
  level = "editor",
  profilesLevel = "gerenciador",
  answers = [],
}: Opening = {}) {
  history.replaceState(null, "", address);
  const requests = fakeApi(session(), ...answers);
  fakeRead(
    "/api/v1/me",
    json(
      200,
      me("Ana Souza", {
        "gerenciamento/usuarios": level,
        "gerenciamento/permissoes": profilesLevel,
      }),
    ),
  );
  fakeRead(searchUrl, emptyPage);
  fakeRead(profilesUrl, json(200, []));
  const actor = userEvent.setup();
  render(<App />);
  await screen.findByRole("tab");
  return { actor, requests };
}

const button = (name: string) => screen.getByRole("button", { name });

// #189-T01
test.each([
  ["editor", true],
  ["gerenciador", true],
  ["leitor", false],
])("offers a new user according to the level: %s", async (level, offered) => {
  await openUsers({ level });

  await screen.findByText("Nenhum usuário nesta situação.");

  expect(screen.queryByRole("button", { name: "Novo usuário" }) !== null).toBe(
    offered,
  );
});

const newAddress = `${listAddress}/novo`;

const heading = (name: string, level = 1) =>
  screen.getByRole("heading", { level, name });

const sections = () =>
  screen
    .getAllByRole("heading", { level: 2 })
    .map((section) => section.textContent);

const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

// #189-T02
test("opens an empty form in the same tab", async () => {
  const { actor } = await openUsers();

  await actor.click(
    await screen.findByRole("button", { name: "Novo usuário" }),
  );

  expect(screen.getAllByRole("tab")).toHaveLength(1);
  expect(screen.getByRole("tab", { name: "Novo usuário" })).toBeDefined();
  expect(document.activeElement).toBe(heading("Novo usuário"));
  expect(location.hash).toBe(newAddress);
  expect(sections()).toEqual([
    "Dados pessoais",
    "Acesso ao sistema",
    "Telefone e endereço (opcional)",
    "Contato de emergência (opcional)",
    "Perfis de permissão",
  ]);
  expect(field("Tipo sanguíneo (opcional)").value).toBe("");
  expect(
    screen.getByRole<HTMLOptionElement>("option", { name: "Não informado" })
      .selected,
  ).toBe(true);
  expect(field("Senha temporária").type).toBe("text");
  for (const name of ["Login", "Senha temporária", "Nome completo"]) {
    expect(field(name).getAttribute("autocomplete")).toBe("off");
  }
  expect(field("Login").getAttribute("spellcheck")).toBe("false");
  expect(field("Login").getAttribute("autocapitalize")).toBe("none");
});

// #189-T03
test("opens the form by its address", async () => {
  await openUsers({ address: newAddress });

  expect(screen.getByRole("tab", { name: "Novo usuário" })).toBeDefined();
  expect(heading("Novo usuário")).toBeDefined();
  expect(field("Nome completo")).toBeDefined();
});

// #189-T04
test("refuses the address to someone who only reads", async () => {
  const { actor, requests } = await openUsers({
    address: newAddress,
    level: "leitor",
  });

  expect(
    screen.getByText(
      "Você não tem permissão para fazer isso. Se precisar, fale com o responsável pelo sistema.",
    ),
  ).toBeDefined();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(requests.map(({ url }) => url)).not.toContain(profilesUrl);

  await actor.click(button("Voltar para a lista"));

  expect(heading("Usuários")).toBeDefined();
});

const suggestionUrl = "/api/v1/users/login-suggestion";

const suggestion = (login: string) => json(200, { login });

const suggestions = (requests: SentRequest[]) =>
  requests.filter(({ url }) => url === suggestionUrl);

/** Longer than the wait for the suggestion, for a test to see that none was asked. */
const pause = () => act(() => new Promise((done) => setTimeout(done, 400)));

/** An answer that arrives only when the test says so. */
function heldAnswer() {
  let resolve: (response: Response) => void;
  const response = new Promise<Response>((onResolve) => {
    resolve = onResolve;
  });

  return {
    answer: () => response,
    arrive: async (answer: Answer) => {
      await act(async () => resolve(await answer()));
    },
  };
}

/** Opens the form, with the answers to each suggestion of login, in order. */
async function openForm(suggested: Answer[] = [], opening: Opening = {}) {
  const opened = await openUsers({ address: newAddress, ...opening });
  if (suggested.length) fakeRead(suggestionUrl, ...suggested);
  return opened;
}

// #189-T05
test("suggests a login while the name is typed", async () => {
  const { actor, requests } = await openForm([suggestion("ana.souza")]);

  await actor.type(field("Nome completo"), "Ana Paula Souza");

  await waitFor(() => expect(field("Login").value).toBe("ana.souza"));
  expect(suggestions(requests)).toMatchObject([
    { method: "POST", body: { fullName: "Ana Paula Souza" } },
  ]);
});

// #189-T06
test("stops suggesting once the person types a login", async () => {
  const { actor, requests } = await openForm([suggestion("bruno.lima")]);
  await actor.type(field("Login"), "ana.rh");

  await actor.type(field("Nome completo"), "Ana Souza");
  await pause();

  expect(suggestions(requests)).toHaveLength(0);
  expect(field("Login").value).toBe("ana.rh");

  await actor.clear(field("Login"));
  await actor.type(field("Nome completo"), " Lima");

  await waitFor(() => expect(field("Login").value).toBe("bruno.lima"));
});

// #189-T07
test("discards a late suggestion", async () => {
  const first = heldAnswer();
  const second = heldAnswer();
  const third = heldAnswer();
  const { actor, requests } = await openForm([
    first.answer,
    second.answer,
    third.answer,
  ]);
  await actor.type(field("Nome completo"), "Ana Souza");
  await waitFor(() => expect(suggestions(requests)).toHaveLength(1));
  await actor.type(field("Nome completo"), " Lima");
  await waitFor(() => expect(suggestions(requests)).toHaveLength(2));

  await second.arrive(suggestion("ana.lima"));
  await first.arrive(suggestion("ana.souza"));

  expect(field("Login").value).toBe("ana.lima");

  await actor.type(field("Nome completo"), " Dias");
  await waitFor(() => expect(suggestions(requests)).toHaveLength(3));
  await actor.clear(field("Login"));
  await actor.type(field("Login"), "ana.rh");
  await third.arrive(suggestion("ana.dias"));

  expect(field("Login").value).toBe("ana.rh");
});

// #189-T08
test("goes on without a suggestion when it fails", async () => {
  const { actor, requests } = await openForm([networkFailure]);
  await actor.type(field("Nome completo"), "Ana Souza");
  await waitFor(() => expect(suggestions(requests)).toHaveLength(1));
  await pause();

  expect(field("Login").value).toBe("");
  expect(screen.queryByRole("alert")).toBeNull();

  await actor.type(field("Login"), "ana.rh");

  expect(field("Login").value).toBe("ana.rh");
});

// #189-T09
test.each([
  ["CPF (opcional)", "52998224725", "529.982.247-25"],
  ["Telefone", "2134567890", "(21) 3456-7890"],
  ["Telefone", "21987654321", "(21) 98765-4321"],
  ["Telefone do contato", "21987654321", "(21) 98765-4321"],
  ["CEP", "20040020", "20040-020"],
  ["Data de nascimento (opcional)", "17041990", "17/04/1990"],
  ["CPF (opcional)", "529", "529"],
  ["CPF (opcional)", "5a2-9b9.8", "529.98"],
])("formats %s while %s is typed", async (label, typed, shown) => {
  const { actor } = await openForm();

  await actor.type(field(label), typed);

  expect(field(label).value).toBe(shown);
});

// #189-T10
test("keeps the cursor by the digit being corrected", async () => {
  const { actor } = await openForm();
  const cpf = field("CPF (opcional)");
  await actor.type(cpf, "52998224725");

  // Right after the 2 of "529".
  await actor.type(cpf, "{Backspace}3", {
    initialSelectionStart: 2,
    initialSelectionEnd: 2,
  });

  expect(cpf.value).toBe("539.982.247-25");
  expect(cpf.selectionStart).toBe(2);
});

// #189-T25
test("lets the Delete key go past a separator", async () => {
  const { actor } = await openForm();
  const cpf = field("CPF (opcional)");
  await actor.type(cpf, "52998224725");

  // Right before the first dot.
  await actor.type(cpf, "{Delete}{Delete}", {
    initialSelectionStart: 3,
    initialSelectionEnd: 3,
  });

  expect(cpf.value).toBe("529.822.472-5");
});

// #189-T11
test("shows every digit when there are too many", async () => {
  const { actor, requests } = await openForm([], { answers: [noAnswerYet] });

  await actor.click(field("Telefone"));
  await actor.paste("+55 21 98765-4321");

  expect(field("Telefone").value).toBe("5521987654321");

  await actor.click(button("Cadastrar usuário"));
  await actor.click(button("Salvar sem perfil"));

  expect(requests.at(-1)!.body).toMatchObject({ phone: "5521987654321" });
});

const profile = (name: string, description = "", isSystem = false) => ({
  id: name,
  name,
  description,
  isSystem,
});

const profiles = [
  profile("Gerenciador", "Acesso a tudo.", true),
  profile("Vendedor"),
];

const profileList = (...items: unknown[]) => json(200, items);

/** Opens the form with the answers to each reading of the profiles. */
async function openWithProfiles(
  read: Answer[] = [profileList(...profiles)],
  opening: Opening = {},
) {
  // The answers are prepared before the screen is there to ask.
  const opened = openUsers({ address: newAddress, ...opening });
  fakeRead(profilesUrl, ...read);
  return await opened;
}

const choices = () =>
  within(
    screen.getByRole("group", { name: "Perfis de permissão" }),
  ).getAllByRole<HTMLInputElement>("checkbox");

// #189-T12
test("lists the profiles also without access to Permissões", async () => {
  await openWithProfiles(undefined, { profilesLevel: "negado" });

  await screen.findByRole("checkbox", { name: /Vendedor/ });

  expect(choices().map((box) => box.closest("label")!.textContent)).toEqual([
    "Gerenciador SistemaAcesso a tudo.",
    "Vendedor Sem descrição.",
  ]);
  expect(screen.queryByRole("link", { name: "Permissões" })).toBeNull();
});

const permissionsLink = () =>
  within(screen.getByRole("tabpanel")).getByRole("link", {
    name: "Permissões",
  });

const tabNames = () => screen.getAllByRole("tab").map((tab) => tab.textContent);

// #189-T13
test("opens Permissões in one more tab and refreshes the options on return", async () => {
  const seller = profile("Vendedor");
  const driver = profile("Motorista");
  const { actor } = await openWithProfiles([
    profileList(seller, driver),
    // The reading of the list of profiles, then the options again, without Motorista.
    profileList(),
    profileList(seller, profile("Financeiro")),
    profileList(),
  ]);
  await actor.type(field("Nome completo"), "Ana Souza");
  await actor.click(await screen.findByRole("checkbox", { name: /Vendedor/ }));
  await actor.click(screen.getByRole("checkbox", { name: /Motorista/ }));

  await actor.click(permissionsLink());

  expect(tabNames()).toEqual([
    expect.stringContaining("Novo usuário"),
    "Permissões",
  ]);
  expect(screen.getAllByRole("tab")[1].getAttribute("aria-selected")).toBe(
    "true",
  );
  await actor.click(screen.getAllByRole("tab")[0]);
  await screen.findByRole("checkbox", { name: /Financeiro/ });
  expect(field("Nome completo").value).toBe("Ana Souza");
  expect(choices().map((box) => box.checked)).toEqual([true, false]);

  await actor.pointer({ keys: "[MouseMiddle]", target: permissionsLink() });

  expect(tabNames()).toHaveLength(3);
  expect(screen.getAllByRole("tab")[2].getAttribute("aria-selected")).toBe(
    "true",
  );
});

// #189-T14
test("lets the profiles be read again when they do not load", async () => {
  const { actor } = await openWithProfiles([
    networkFailure,
    profileList(...profiles),
  ]);
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Não foi possível concluir agora. Verifique a internet e tente de novo.",
  );
  await actor.type(field("Nome completo"), "Ana Souza");

  await actor.click(button("Tentar de novo"));

  expect(
    await screen.findByRole("checkbox", { name: /Vendedor/ }),
  ).toBeDefined();
  expect(field("Nome completo").value).toBe("Ana Souza");
});

const usersUrl = "/api/v1/users";

const sent = (requests: SentRequest[]) =>
  requests.filter(({ url }) => url === usersUrl);

const saveButton = () => button("Cadastrar usuário");

const question = () => screen.getByRole("dialog");

// #189-T15
test("asks before registering without a profile", async () => {
  const { actor, requests } = await openForm();

  await actor.click(saveButton());

  expect(question().textContent).toContain("Salvar sem nenhum perfil?");
  expect(question().textContent).toContain(
    "Esta pessoa vai conseguir entrar no sistema, mas não vai ver nenhuma tela até receber um perfil.",
  );
  await actor.click(button("Escolher um perfil"));
  expect(screen.queryByRole("dialog")).toBeNull();

  await actor.type(field("Nome de exibição"), "Ana Souza");
  await actor.click(saveButton());

  expect(question().textContent).toContain("Ana Souza vai conseguir entrar");
  expect(sent(requests)).toHaveLength(0);
});

const created = json(201, { displayName: "Ana Souza" });

// #189-T16
test("registers without a profile when the person confirms", async () => {
  const { actor, requests } = await openForm([], { answers: [created] });
  await actor.click(saveButton());

  await actor.click(button("Salvar sem perfil"));

  await waitFor(() => expect(sent(requests)).toHaveLength(1));
  expect(sent(requests)[0]).toMatchObject({
    method: "POST",
    body: { profileIds: [] },
  });
});

const typedUser = [
  ["Nome completo", "Ana Paula Souza"],
  ["Nome de exibição", "Ana Souza"],
  ["CPF (opcional)", "52998224725"],
  ["RG (opcional)", "12.345.678-9"],
  ["Data de nascimento (opcional)", "17041990"],
  ["Login", "ana.souza"],
  ["Senha temporária", " senha 123 "],
  ["E-mail (opcional)", "ana.souza@example.com"],
  ["Telefone", "21987654321"],
  ["CEP", "20040020"],
  ["Rua", "Rua da Assembleia"],
  ["Número", "10"],
  ["Complemento", "sala 501"],
  ["Bairro", "Centro"],
  ["Cidade", "Rio de Janeiro"],
  ["Nome do contato", "Marcos Souza"],
  ["Parentesco", "irmão"],
  ["Telefone do contato", "21998765432"],
];

// #189-T17
test("sends the whole record and goes back to the list", async () => {
  const { actor, requests } = await openWithProfiles(undefined, {
    answers: [created],
  });
  for (const [label, value] of typedUser) {
    await actor.click(field(label));
    await actor.paste(value);
  }
  await actor.selectOptions(field("Tipo sanguíneo (opcional)"), "O+");
  await actor.click(await screen.findByRole("checkbox", { name: /Vendedor/ }));
  const reads = (url: string) =>
    requests.filter((request) => request.url === url).length;
  const menuReads = reads("/api/v1/me");

  await actor.click(saveButton());

  expect(
    await screen.findByText(
      "Cadastro de Ana Souza criado. Passe a senha temporária para a pessoa: ela vai criar a própria senha ao entrar.",
    ),
  ).toBeDefined();
  expect(heading("Usuários")).toBeDefined();
  await waitFor(() => expect(reads(searchUrl)).toBe(1));
  await waitFor(() => expect(reads("/api/v1/me")).toBe(menuReads + 1));
  expect(sent(requests)).toHaveLength(1);
  expect(sent(requests)[0].body).toEqual({
    login: "ana.souza",
    email: "ana.souza@example.com",
    fullName: "Ana Paula Souza",
    displayName: "Ana Souza",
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
      name: "Marcos Souza",
      relationship: "irmão",
      phone: "21998765432",
    },
    profileIds: ["Vendedor"],
    temporaryPassword: " senha 123 ",
  });
});

const refused = (errors: Record<string, string>) =>
  json(400, {
    code: "validation_failed",
    message: "Há campos para corrigir.",
    errors: Object.fromEntries(
      Object.entries(errors).map(([name, message]) => [name, [message]]),
    ),
  });

const refusal = {
  displayName: "Informe como o nome vai aparecer no sistema.",
  temporaryPassword: "Informe a senha temporária.",
  "address.cep": "O CEP precisa ter 8 números.",
  "emergencyContact.phone": "Digite o telefone com DDD. Ex.: (21) 98765-4321.",
};

const describedBy = (input: HTMLElement) =>
  (input.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent);

/** Saves, confirming that there is no profile. */
async function register(actor: UserEvent) {
  await actor.click(saveButton());
  await actor.click(button("Salvar sem perfil"));
}

// #189-T18
test("shows each error below its field", async () => {
  const { actor } = await openForm([], { answers: [refused(refusal)] });

  await register(actor);

  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Falta corrigir 4 campos. Eles estão destacados abaixo.",
  );
  const invalid = [
    "Nome de exibição",
    "Senha temporária",
    "CEP",
    "Telefone do contato",
  ];
  Object.values(refusal).forEach((message, position) => {
    const input = field(invalid[position]);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(describedBy(input)).toContain(message);
  });
  expect(field("Telefone").getAttribute("aria-invalid")).toBeNull();
  expect(document.activeElement).toBe(field("Nome de exibição"));
});

// #189-T19
test("takes the message away when its field changes", async () => {
  const { actor } = await openForm([suggestion("ana.souza")], {
    answers: [
      refused({
        login: "Informe o login.",
        "address.cep": "O CEP precisa ter 8 números.",
        displayName: "Informe como o nome vai aparecer no sistema.",
      }),
    ],
  });
  await register(actor);
  await screen.findByRole("alert");

  await actor.type(field("CEP"), "2");

  expect(screen.queryByText("O CEP precisa ter 8 números.")).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(
    "Falta corrigir 2 campos. Eles estão destacados abaixo.",
  );

  await actor.type(field("Nome completo"), "Ana Souza");

  await waitFor(() => expect(field("Login").value).toBe("ana.souza"));
  expect(screen.queryByText("Informe o login.")).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(
    "Falta corrigir 1 campo. Ele está destacado abaixo.",
  );
});

// #189-T20
test.each([
  [
    "without a connection",
    networkFailure,
    "Não foi possível concluir agora. Verifique a internet e tente de novo.",
  ],
  [
    "when refused",
    json(403, {
      code: "forbidden",
      message:
        "Você não tem permissão para fazer isso. Se precisar, fale com o responsável pelo sistema.",
    }),
    "Você não tem permissão para fazer isso. Se precisar, fale com o responsável pelo sistema.",
  ],
])("keeps what was typed %s", async (_, answer, message) => {
  const { actor } = await openWithProfiles(undefined, { answers: [answer] });
  await actor.type(field("Nome de exibição"), "Ana Souza");
  await actor.type(field("CPF (opcional)"), "52998224725");
  await actor.type(field("Senha temporária"), "senha-123");
  await actor.click(await screen.findByRole("checkbox", { name: /Vendedor/ }));

  await actor.click(saveButton());

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe(message);
  expect(alert.nextElementSibling!.textContent).toContain("Cadastrar usuário");
  expect(field("Nome de exibição").value).toBe("Ana Souza");
  expect(field("CPF (opcional)").value).toBe("529.982.247-25");
  expect(field("Senha temporária").value).toBe("senha-123");
  expect(choices().map((box) => box.checked)).toEqual([false, true]);
});

// #189-T21
test("sends only once and does not leave while saving", async () => {
  const { actor, requests } = await openForm([], { answers: [noAnswerYet] });
  await actor.type(field("Nome de exibição"), "Ana Souza");
  await register(actor);

  await actor.click(saveButton());

  const close = button("Fechar aba Novo usuário");
  for (const control of [
    saveButton(),
    button("Cancelar"),
    close,
    button("Sair"),
  ]) {
    expect(control.getAttribute("aria-disabled")).toBe("true");
  }
  await actor.click(button("Cancelar"));
  await actor.click(close);
  await actor.click(button("Sair"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(heading("Novo usuário")).toBeDefined();
  expect(sent(requests)).toHaveLength(1);
});

const tab = () => screen.getByRole("tab").textContent;

// #189-T22
test("asks before discarding what was typed", async () => {
  const { actor } = await openWithProfiles();
  const seller = await screen.findByRole("checkbox", { name: /Vendedor/ });

  await actor.type(field("RG (opcional)"), "1");
  expect(tab()).toContain("(não salvo)");
  await actor.clear(field("RG (opcional)"));
  expect(tab()).not.toContain("(não salvo)");

  await actor.selectOptions(field("Tipo sanguíneo (opcional)"), "A+");
  expect(tab()).toContain("(não salvo)");
  await actor.selectOptions(field("Tipo sanguíneo (opcional)"), "");
  expect(tab()).not.toContain("(não salvo)");

  await actor.click(seller);
  expect(tab()).toContain("(não salvo)");
  await actor.click(seller);
  expect(tab()).not.toContain("(não salvo)");

  await actor.click(seller);
  await actor.click(button("Cancelar"));

  expect(question().textContent).toContain("Descartar as alterações?");
  await actor.click(button("Descartar alterações"));
  expect(heading("Usuários")).toBeDefined();
});

// #189-T26
test("drops from the choice a profile that no longer exists", async () => {
  const seller = profile("Vendedor");
  const { actor, requests } = await openWithProfiles(
    [
      profileList(seller, profile("Motorista")),
      profileList(),
      profileList(seller),
    ],
    { answers: [created] },
  );
  await actor.click(await screen.findByRole("checkbox", { name: /Vendedor/ }));
  await actor.click(screen.getByRole("checkbox", { name: /Motorista/ }));
  await actor.click(permissionsLink());

  await actor.click(screen.getAllByRole("tab")[0]);
  await waitFor(() => expect(choices()).toHaveLength(1));
  await actor.click(saveButton());

  await waitFor(() => expect(sent(requests)).toHaveLength(1));
  expect(sent(requests)[0].body).toMatchObject({ profileIds: ["Vendedor"] });
});

// #189-T27
test("leaves a mistyped e-mail for the API to refuse", async () => {
  const message =
    "Este e-mail não parece válido. Confira se ele tem @ e o domínio, por exemplo ana@empresa.com.br.";
  const { actor, requests } = await openForm([], {
    answers: [refused({ email: message })],
  });
  const email = field("E-mail (opcional)");
  await actor.type(email, "ana");

  await register(actor);

  await waitFor(() => expect(sent(requests)).toHaveLength(1));
  expect(sent(requests)[0].body).toMatchObject({ email: "ana" });
  await waitFor(() => expect(describedBy(email)).toContain(message));
  expect(email.getAttribute("inputmode")).toBe("email");
  expect(email.getAttribute("autocapitalize")).toBe("none");
  expect(email.getAttribute("spellcheck")).toBe("false");
});
