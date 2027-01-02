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
  await waitFor(() => expect(tabNames()).toEqual(["Vendedor"]));
  expect(location.hash).toBe(sellerAddress);
  expect(descriptionField().value).toBe("Equipe comercial");
  expect(levelOf("Clientes", "Editor").checked).toBe(true);
  expect(levelOf("Usuários", "Negado").checked).toBe(true);
  expect(document.activeElement).toBe(heading("Vendedor"));
});

const newTabGestures: [string, (user: UserEvent, link: Element) => unknown][] =
  [
    [
      "Ctrl",
      async (user, link) => {
        await user.keyboard("{Control>}");
        await user.click(link);
        await user.keyboard("{/Control}");
      },
    ],
    [
      "Shift",
      async (user, link) => {
        await user.keyboard("{Shift>}");
        await user.click(link);
        await user.keyboard("{/Shift}");
      },
    ],
    [
      "the middle button",
      (user, link) => user.pointer({ keys: "[MouseMiddle]", target: link }),
    ],
  ];

// #149-T02
test.each(newTabGestures)(
  "opens the profile in another tab with %s",
  async (_, gesture) => {
    const { user } = await openAt();

    await gesture(user, await findLink("Vendedor"));

    await waitFor(() => expect(tabNames()).toEqual(["Permissões", "Vendedor"]));
    expect(selectedTab().textContent).toBe("Vendedor");
  },
);

// #149-T03
test("opens the profile by its address", async () => {
  await openAt(sellerAddress);

  expect(await screen.findByDisplayValue("Vendedor")).toBe(nameField());
  await waitFor(() => expect(tabNames()).toEqual(["Vendedor"]));
  expect(location.hash).toBe(sellerAddress);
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

const menuButton = (name: string) =>
  within(screen.getByRole("navigation", { name: "Menu principal" })).getByRole(
    "button",
    { name },
  );

/** Opens one more tab of Permissões, from the menu. */
async function openListTab(user: UserEvent) {
  const area = menuButton("Gerenciamento");
  if (area.getAttribute("aria-expanded") === "false") await user.click(area);
  await user.click(menuButton("Permissões"));
}

// #149-T04
test("goes to the tab that already shows the profile of the address", async () => {
  const { user } = await openAt(sellerAddress);
  await screen.findByDisplayValue("Vendedor");
  await openListTab(user);
  expect(tabNames()).toEqual(["Vendedor", "Permissões"]);

  await goTo(sellerAddress);

  expect(tabNames()).toEqual(["Vendedor", "Permissões"]);
  expect(selectedTab().textContent).toBe("Vendedor");
});

// #149-T05
test.each([
  ["an id that is not a GUID", `${listAddress}/abc`],
  ["a screen not built yet", `#/comercial/clientes/${sellerId}`],
])("warns that a record address with %s does not exist", async (_, hash) => {
  history.replaceState(null, "", hash);
  fakeApi(session());
  render(<App />);

  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Esta tela não existe. Confira o endereço ou escolha uma tela no menu.",
  );
  expect(screen.queryByRole("tab")).toBeNull();
});

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

const click = (user: UserEvent, name: string) =>
  user.click(screen.getByRole("button", { name }));

// #149-T06
test("lets the profile be read again when it does not load", async () => {
  history.replaceState(null, "", sellerAddress);
  fakeApi(session());
  let fail!: (reason: Error) => void;
  const pending = () =>
    new Promise<Response>((_, reject) => {
      fail = reject;
    });
  fakeRead(sellerUrl, pending, json(200, record()));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("tab");

  expect(heading("Perfil")).toBeDefined();
  expect(tabNames()).toEqual(["Perfil"]);
  expect(screen.getByText("Carregando…")).toBeDefined();
  // The tab may show before the profile is asked for.
  await waitFor(() => expect(fail).toBeDefined());
  await act(async () => fail(new TypeError("Failed to fetch")));
  expect(screen.getByRole("alert").textContent).toBe(noAnswerMessage);
  expect(tabNames()).toEqual(["Perfil"]);
  await click(user, "Tentar de novo");

  expect(await screen.findByDisplayValue("Vendedor")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

// #149-T07
test("says that the profile does not exist anymore", async () => {
  history.replaceState(null, "", sellerAddress);
  fakeApi(session());
  const gone = { code: "not_found", message: "Registro não encontrado." };
  fakeRead(sellerUrl, json(404, gone));
  fakeRead(profilesUrl, json(200, []));
  const user = userEvent.setup();
  render(<App />);

  expect((await screen.findByRole("alert")).textContent).toBe(gone.message);
  expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
  await click(user, "Voltar para a lista");

  expect(await screen.findByRole("table")).toBeDefined();
});

const buttonNames = () =>
  within(screen.getByRole("tabpanel"))
    .getAllByRole("button")
    .map((button) => button.textContent);

async function openSeller(
  level = "gerenciador",
  ...answers: Parameters<typeof fakeApi>
) {
  const opened = await openAt(sellerAddress, level, ...answers);
  await screen.findByDisplayValue("Vendedor");
  return opened;
}

// #149-T08
test.each([
  ["leitor", ["Voltar para a lista"]],
  ["editor", ["Salvar perfil", "Cancelar", "Duplicar perfil"]],
  [
    "gerenciador",
    ["Salvar perfil", "Cancelar", "Duplicar perfil", "Excluir perfil"],
  ],
])("shows the buttons of %s", async (level, buttons) => {
  await openSeller(level);

  expect(buttonNames()).toEqual(buttons);
});

const readerNotice =
  "Você pode consultar este cadastro, mas não alterar. Para mudar alguma informação, fale com quem tem acesso de Editor nesta tela.";
const editorLead =
  "As mudanças valem para todas as pessoas que usam este perfil.";

const areaSelects = () =>
  screen.queryAllByLabelText("Mudar todas desta área para");

// #149-T09
test("lets a reader only look at the profile", async () => {
  await openSeller("leitor");

  expect(screen.getByRole("status").textContent).toBe(readerNotice);
  expect(screen.queryByText(editorLead)).toBeNull();
  expect(nameField().matches(":disabled")).toBe(true);
  expect(descriptionField().matches(":disabled")).toBe(true);
  for (const radio of screen.getAllByRole("radio")) {
    expect(radio.matches(":disabled")).toBe(true);
  }
  expect(levelOf("Clientes", "Editor").checked).toBe(true);
  expect(areaSelects()).toHaveLength(0);
});

/** Opens a profile that has no description, as someone with `level` on Permissões. */
async function openWithoutDescription(level: string) {
  history.replaceState(null, "", sellerAddress);
  fakeApi(session());
  fakeRead("/api/v1/me", meWith(level));
  fakeRead(sellerUrl, json(200, record({ description: "" })));
  render(<App />);
  await screen.findByDisplayValue("Vendedor");
}

// #184-T01
test("shows a disabled field with no value empty, without example text", async () => {
  await openWithoutDescription("leitor");

  expect(descriptionField().matches(":disabled")).toBe(true);
  expect(descriptionField().value).toBe("");
  expect(descriptionField().getAttribute("placeholder")).toBeNull();
});

// #184-T02
test("keeps the example text in a field that accepts typing", async () => {
  await openWithoutDescription("editor");

  expect(descriptionField().matches(":disabled")).toBe(false);
  expect(descriptionField().getAttribute("placeholder")).toBe(
    "Para quem é este perfil",
  );
});

const managerId = "00000000-0000-7000-8000-000000000002";
const managerUrl = `${profilesUrl}/${managerId}`;
const systemMessage =
  "O perfil Gerenciador é do sistema e não pode ser alterado nem excluído.";

const manager = record({
  id: managerId,
  name: "Gerenciador",
  description: "Acesso total.",
  isSystem: true,
  levels: screenKeys.map((key) => ({ screen: key, level: "gerenciador" })),
});

/** Opens the system profile as someone with `level` on Permissões. */
async function openManager(level: string) {
  history.replaceState(null, "", `${listAddress}/${managerId}`);
  fakeApi(session());
  fakeRead("/api/v1/me", meWith(level));
  fakeRead(managerUrl, json(200, manager));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByDisplayValue("Gerenciador");
  return user;
}

// #149-T10
test.each([
  ["gerenciador", ["Voltar para a lista", "Duplicar perfil"]],
  ["leitor", ["Voltar para a lista"]],
])("protects the system profile from %s", async (level, buttons) => {
  await openManager(level);

  expect(screen.getByRole("status").textContent).toBe(systemMessage);
  expect(screen.queryByText(readerNotice)).toBeNull();
  expect(nameField().matches(":disabled")).toBe(true);
  expect(buttonNames()).toEqual(buttons);
});

const levelsRequest =
  "Para cada tela abaixo, escolha um destes níveis. Telas novas começam como Negado.";
const levelsExplanation = "O que cada nível permite fazer.";

// #198-T01
test.each([
  ["a reader on a profile", () => openSeller("leitor")],
  ["a manager on the system profile", () => openManager("gerenciador")],
])("explains the levels to %s without asking to choose", async (_, open) => {
  await open();

  expect(screen.queryByText(levelsExplanation)).not.toBeNull();
  expect(screen.queryByText(levelsRequest)).toBeNull();
});

// #198-T02
test("keeps asking who may change the profile to choose the levels", async () => {
  await openSeller("editor");

  expect(screen.queryByText(levelsRequest)).not.toBeNull();
  expect(screen.queryByText(levelsExplanation)).toBeNull();
});

const sent = (requests: SentRequest[], method: string) =>
  requests.filter(
    (request) =>
      request.method === method && request.url.startsWith(profilesUrl),
  );

const rename = async (user: UserEvent, name: string) => {
  await user.clear(nameField());
  await user.type(nameField(), name);
};

const save = (user: UserEvent) => click(user, "Salvar perfil");

const readsOfMe = (requests: SentRequest[]) =>
  requests.filter(({ url }) => url === "/api/v1/me").length;

const saved = () => json(200, record({ name: "Vendedor Sênior" }));

// #149-T11
test("saves the changes with the version that was read", async () => {
  const { user, requests } = await openSeller("gerenciador", saved());
  await rename(user, "Vendedor Sênior");

  await save(user);

  expect(
    await screen.findByText("Perfil Vendedor Sênior salvo."),
  ).toBeDefined();
  const [put, ...more] = sent(requests, "PUT");
  expect(more).toHaveLength(0);
  expect(put.url).toBe(sellerUrl);
  expect(put.headers.get("If-Match")).toBe('"318"');
  expect(put.body).toEqual({
    name: "Vendedor Sênior",
    description: "Equipe comercial",
    levels: record().levels,
  });
  expect(await screen.findByRole("table")).toBeDefined();
  expect(tabNames()).toEqual(["Permissões"]);
  await waitFor(() => expect(readsOfMe(requests)).toBe(2));
});

// #149-T12
test("marks the tab only while the profile differs from the stored one", async () => {
  const { user } = await openSeller();
  await waitFor(() => expect(tabNames()).toEqual(["Vendedor"]));

  await user.click(levelOf("Usuários", "Leitor"));
  expect(tabNames()).toEqual(["Vendedor (não salvo)"]);

  await user.click(levelOf("Usuários", "Negado"));
  expect(tabNames()).toEqual(["Vendedor"]);
});

const createdLine = "Criado por Admin em 12/09/2026 às 09:58";
const changedLine = "Última alteração por Bruno Lima em 20/09/2026 às 22:41";

// #149-T13
test("shows who created and who changed the profile", async () => {
  const { user } = await openSeller();

  expect(screen.getByText(createdLine)).toBeDefined();
  expect(screen.getByText(changedLine)).toBeDefined();
  await click(user, "Cancelar");
  await click(user, "Novo perfil");
  expect(screen.queryByText(/Criado por|Última alteração/)).toBeNull();
});

const conflictMessage =
  "Este cadastro foi alterado por Bruno Lima enquanto você editava. Recarregue para ver a versão atual.";
const conflict = () =>
  json(409, { code: "concurrency_conflict", message: conflictMessage });

const dialog = () => screen.getByRole("dialog");
const dialogTitle = () =>
  within(dialog()).getByRole("heading", { level: 2 }).textContent;

/** Opens the profile, changes its name and saves into a conflict. */
async function saveIntoConflict(...answers: Parameters<typeof fakeApi>) {
  const opened = await openSeller("gerenciador", conflict(), ...answers);
  await rename(opened.user, "Vendedor Sênior");
  await save(opened.user);
  await screen.findByRole("dialog");
  return opened;
}

// #149-T14
test("warns that someone else changed the profile", async () => {
  await saveIntoConflict();

  expect(dialogTitle()).toBe("Outra pessoa alterou este cadastro");
  expect(within(dialog()).getByText(conflictMessage)).toBeDefined();
  expect(document.activeElement?.textContent).toBe("Continuar aqui");
  expect(nameField().value).toBe("Vendedor Sênior");
});

const changedByOther = record({
  name: "Vendas",
  description: "Outra descrição",
  version: "319",
});

// #149-T15
test("shows the current version on reload", async () => {
  const { user, requests } = await saveIntoConflict(saved());
  fakeRead(sellerUrl, json(200, changedByOther));

  await click(user, "Recarregar");

  expect(await screen.findByDisplayValue("Vendas")).toBe(nameField());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(descriptionField().value).toBe("Outra descrição");
  await waitFor(() => expect(tabNames()).toEqual(["Vendas"]));
  expect(document.activeElement).toBe(heading("Vendas"));
  await save(user);
  await waitFor(() => expect(sent(requests, "PUT")).toHaveLength(2));
  expect(sent(requests, "PUT")[1].headers.get("If-Match")).toBe('"319"');
});

// #149-T16
test.each([
  ["the button", (user: UserEvent) => click(user, "Continuar aqui")],
  ["Esc", (user: UserEvent) => user.keyboard("{Escape}")],
])("keeps what was typed on continuing with %s", async (_, go) => {
  const { user, requests } = await saveIntoConflict(conflict());

  await go(user);

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(nameField().value).toBe("Vendedor Sênior");
  expect(tabNames()).toEqual(["Vendedor (não salvo)"]);
  await save(user);
  expect(await screen.findByRole("dialog")).toBeDefined();
  expect(sent(requests, "PUT")[1].headers.get("If-Match")).toBe('"318"');
});

const copyAddress = `${listAddress}/novo?copiar=${sellerId}`;

async function duplicate(user: UserEvent) {
  await click(user, "Duplicar perfil");
  await screen.findByDisplayValue("Cópia de Vendedor");
}

// #149-T17
test("opens the copy already filled in the same tab", async () => {
  const { user, requests } = await openSeller();

  await duplicate(user);

  expect(tabNames()).toEqual(["Novo perfil"]);
  expect(heading("Novo perfil")).toBeDefined();
  expect(location.hash).toBe(copyAddress);
  expect(descriptionField().value).toBe("Equipe comercial");
  expect(levelOf("Clientes", "Editor").checked).toBe(true);
  expect(screen.queryByText(/Criado por/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Excluir perfil" })).toBeNull();
  expect(sent(requests, "POST")).toHaveLength(0);
});

const created = () => json(201, record({ name: "Cópia de Vendedor" }));

// #149-T18
test("saves the copy as a new profile", async () => {
  const { user, requests } = await openSeller("gerenciador", created());
  await duplicate(user);

  await save(user);

  expect(
    await screen.findByText("Perfil Cópia de Vendedor salvo."),
  ).toBeDefined();
  const [post, ...more] = sent(requests, "POST");
  expect(more).toHaveLength(0);
  expect(post.body).toEqual({
    name: "Cópia de Vendedor",
    description: "Equipe comercial",
    levels: record().levels,
  });
  expect(sent(requests, "PUT")).toHaveLength(0);
});

// #149-T19
test("duplicates the system profile", async () => {
  const user = await openManager("gerenciador");

  await click(user, "Duplicar perfil");

  expect(await screen.findByDisplayValue("Cópia de Gerenciador")).toBeDefined();
  expect(nameField().matches(":disabled")).toBe(false);
  for (const name of ["Usuários", "Clientes", "Contas a Pagar"]) {
    expect(levelOf(name, "Gerenciador").checked).toBe(true);
    expect(levelOf(name, "Gerenciador").matches(":disabled")).toBe(false);
  }
});

const discardTitle = "Descartar as alterações?";

// #149-T20
test("asks before duplicating with changes", async () => {
  const { user } = await openSeller();
  await rename(user, "Outro nome");

  await click(user, "Duplicar perfil");
  expect(dialogTitle()).toBe(discardTitle);
  await click(user, "Continuar editando");
  expect(nameField().value).toBe("Outro nome");
  expect(tabNames()).toEqual(["Vendedor (não salvo)"]);

  await click(user, "Duplicar perfil");
  await click(user, "Descartar alterações");

  expect(await screen.findByDisplayValue("Cópia de Vendedor")).toBeDefined();
  expect(tabNames()).toEqual(["Novo perfil"]);
});

// #149-T21
test("opens the copy by its address", async () => {
  await openAt(copyAddress);

  expect(await screen.findByDisplayValue("Cópia de Vendedor")).toBeDefined();
  expect(tabNames()).toEqual(["Novo perfil"]);
  expect(location.hash).toBe(copyAddress);
});

const refusal =
  "Você não tem permissão para fazer isso. Se precisar, fale com o responsável pelo sistema.";

// #149-T22
test("refuses the copy to someone who only reads", async () => {
  const { requests } = await openAt(copyAddress, "leitor");

  expect(screen.getByText(refusal)).toBeDefined();
  expect(
    screen.getByRole("button", { name: "Voltar para a lista" }),
  ).toBeDefined();
  expect(requests.filter(({ url }) => url === sellerUrl)).toHaveLength(0);
});

const deleteTitle = "Excluir este perfil?";

// #149-T23
test("asks for confirmation before deleting", async () => {
  const { user, requests } = await openSeller();

  await click(user, "Excluir perfil");

  expect(dialogTitle()).toBe(deleteTitle);
  expect(
    within(dialog()).getByText(
      "O perfil Vendedor será apagado. Não dá para desfazer.",
    ),
  ).toBeDefined();
  expect(document.activeElement?.textContent).toBe("Cancelar");
  await user.click(within(dialog()).getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(nameField().value).toBe("Vendedor");
  expect(sent(requests, "DELETE")).toHaveLength(0);
});

async function confirmDeletion(user: UserEvent) {
  await click(user, "Excluir perfil");
  await user.click(
    within(dialog()).getByRole("button", { name: "Excluir perfil" }),
  );
}

// #149-T24
test("deletes the profile with the version that was read", async () => {
  const { user, requests } = await openSeller("gerenciador", noContent);

  await confirmDeletion(user);

  expect(await screen.findByText("Perfil Vendedor excluído.")).toBeDefined();
  const [remove, ...more] = sent(requests, "DELETE");
  expect(more).toHaveLength(0);
  expect(remove.url).toBe(sellerUrl);
  expect(remove.headers.get("If-Match")).toBe('"318"');
  expect(await screen.findByRole("table")).toBeDefined();
  expect(tabNames()).toEqual(["Permissões"]);
  await waitFor(() => expect(readsOfMe(requests)).toBe(2));
});

const inUseMessage =
  "Ana Souza, Bruno Lima usa(m) este perfil. Tire o perfil dessa(s) pessoa(s) na tela Usuários e depois volte para excluir.";

// #149-T25
test("explains who still has the profile", async () => {
  const inUse = json(409, { code: "profile_in_use", message: inUseMessage });
  const { user } = await openSeller("gerenciador", inUse);

  await confirmDeletion(user);

  await screen.findByText(inUseMessage);
  expect(dialogTitle()).toBe("Este perfil está em uso");
  expect(within(dialog()).getAllByRole("button")).toHaveLength(1);
  await click(user, "Entendi");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(nameField().value).toBe("Vendedor");
});

// #149-T26
test("does nothing else while it deletes", async () => {
  const { user, requests } = await openSeller("gerenciador", noAnswerYet);

  await confirmDeletion(user);
  await click(user, "Excluir perfil");
  await click(user, "Cancelar");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(sent(requests, "DELETE")).toHaveLength(1);
  expect(tabNames()).toEqual(["Vendedor"]);
  for (const name of [
    "Salvar perfil",
    "Cancelar",
    "Duplicar perfil",
    "Excluir perfil",
    "Fechar aba Vendedor",
    "Sair",
  ]) {
    expect(
      screen.getByRole("button", { name }).getAttribute("aria-disabled"),
    ).toBe("true");
  }
});

// #149-T27
test("keeps what was typed when it cannot delete", async () => {
  const { user } = await openSeller("gerenciador", networkFailure);
  await rename(user, "Outro nome");

  await confirmDeletion(user);

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe(noAnswerMessage);
  // Just above the buttons.
  expect(alert.nextElementSibling?.textContent).toContain("Salvar perfil");
  expect(nameField().value).toBe("Outro nome");
  expect(
    screen
      .getByRole("button", { name: "Excluir perfil" })
      .getAttribute("aria-disabled"),
  ).toBeNull();
});

// #149-T28
test("warns of the conflict when deleting too", async () => {
  const { user, requests } = await openSeller("gerenciador", conflict());

  await confirmDeletion(user);

  await screen.findByText(conflictMessage);
  expect(dialogTitle()).toBe("Outra pessoa alterou este cadastro");
  fakeRead(sellerUrl, json(200, changedByOther));
  await click(user, "Recarregar");
  expect(await screen.findByDisplayValue("Vendas")).toBeDefined();
  expect(sent(requests, "DELETE")).toHaveLength(1);
});

// #149-T29
test("separates the name of the profile from the system mark", async () => {
  history.replaceState(null, "", listAddress);
  fakeApi(session());
  fakeRead(profilesUrl, json(200, [summaryOf(managerId, "Gerenciador", true)]));
  render(<App />);

  const link = await findLink("Gerenciador");

  expect(link.closest("td")!.textContent).toContain("Gerenciador Sistema");
});

// #149-T31
test("warns of a conflict only in the tab of the profile", async () => {
  let answer!: (response: Response) => void;
  const delayed = () =>
    new Promise<Response>((resolve) => {
      answer = resolve;
    });
  const { user } = await openSeller("gerenciador", delayed);
  await openListTab(user);
  const [profileTab, listTab] = screen.getAllByRole("tab");
  await user.click(profileTab);
  await rename(user, "Vendedor Sênior");
  await save(user);
  await user.click(listTab);

  await act(async () => answer(await conflict()()));

  // A modal opened in a hidden panel would block the page with nothing to see.
  expect(document.querySelector("dialog")).toBeNull();
  await user.click(profileTab);
  expect(dialogTitle()).toBe("Outra pessoa alterou este cadastro");
});

// #149-T32
test("keeps the confirmation open on returning to the tab", async () => {
  const { user } = await openSeller();
  await openListTab(user);
  await goTo(sellerAddress);
  await click(user, "Excluir perfil");

  await goTo(listAddress);
  expect(document.querySelector("dialog")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  await goTo(sellerAddress);

  expect(dialogTitle()).toBe(deleteTitle);
});
