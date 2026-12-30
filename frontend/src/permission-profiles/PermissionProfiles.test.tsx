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

/** A GUID of its own for each name, as the API would give. */
const idOf = (name: string) =>
  `0192f1a2-0000-7000-8000-${[...name]
    .map((letter) => letter.charCodeAt(0).toString(16))
    .join("")
    .slice(-12)
    .padStart(12, "0")}`;

const profile = (
  name: string,
  userCount = 0,
  grantedCount = 0,
  isSystem = false,
  description = "",
) => ({
  id: idOf(name),
  name,
  description,
  isSystem,
  userCount,
  grantedCount,
  screenCount: 20,
});

const profiles = [
  profile("Financeiro", 1, 2),
  profile("Gerenciador", 3, 20, true, "Acesso total."),
];

/** Opens the system at an address, as someone with `level` on Permissões. */
async function openAt(hash = listAddress, level = "gerenciador") {
  history.replaceState(null, "", hash);
  const requests = fakeApi(session());
  fakeRead(
    "/api/v1/me",
    json(200, me("Ana Souza", { "gerenciamento/permissoes": level })),
  );
  fakeRead(profilesUrl, json(200, profiles));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("tab");
  return { user, requests };
}

const heading = (name: string) =>
  screen.getByRole("heading", { level: 1, name });

const rowOf = (name: string) =>
  within(screen.getByText(name, { selector: ".profile-name" }).closest("tr")!);

// #147-T01
test("lists the profiles with how many people use each one", async () => {
  await openAt();

  await screen.findByRole("table");
  const names = screen
    .getAllByText(/./, { selector: ".profile-name" })
    .map((name) => name.textContent);
  expect(names).toEqual(["Financeiro", "Gerenciador"]);
  const finance = rowOf("Financeiro");
  expect(finance.getByText("Sem descrição.")).toBeDefined();
  expect(finance.getByText("1 usuário")).toBeDefined();
  expect(finance.getByText("2 de 20")).toBeDefined();
  expect(finance.queryByText("Sistema")).toBeNull();
  const manager = rowOf("Gerenciador");
  expect(manager.getByText("Sistema")).toBeDefined();
  expect(manager.getByText("3 usuários")).toBeDefined();
  expect(manager.getByText("20 de 20")).toBeDefined();
  expect(document.activeElement).toBe(heading("Permissões"));
});

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

// #147-T02
test("lets the list be read again when it does not load", async () => {
  history.replaceState(null, "", listAddress);
  fakeApi(session());
  fakeRead(profilesUrl, networkFailure, json(200, profiles));
  const user = userEvent.setup();
  render(<App />);

  expect(
    await screen.findByText("Carregando…", { selector: ".loading" }),
  ).toBeDefined();
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    noAnswerMessage,
  );
  await user.click(screen.getByRole("button", { name: "Tentar de novo" }));

  expect(await screen.findByRole("table")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

const newButton = () => screen.queryByRole("button", { name: "Novo perfil" });

// #147-T03
test.each([
  ["leitor", false],
  ["editor", true],
  ["gerenciador", true],
])("offers a new profile to %s: %s", async (level, offered) => {
  await openAt(listAddress, level);

  await screen.findByRole("table");

  expect(newButton() !== null).toBe(offered);
});

const tabNames = () =>
  screen.queryAllByRole("tab").map((tab) => tab.textContent);

const openNewProfile = async (user: UserEvent) => {
  await user.click(await screen.findByRole("button", { name: "Novo perfil" }));
};

// #147-T04
test("opens the new profile form in the same tab", async () => {
  const { user } = await openAt();

  await openNewProfile(user);

  expect(tabNames()).toEqual(["Novo perfil"]);
  expect(location.hash).toBe(`${listAddress}/novo`);
  await waitFor(() =>
    expect(document.activeElement).toBe(heading("Novo perfil")),
  );
  await user.click(screen.getByRole("button", { name: "Gerenciamento" }));
  expect(
    screen
      .getByRole("button", { name: "Permissões" })
      .getAttribute("aria-current"),
  ).toBe("page");
});

// #147-T05
test("clears the notices at the top when the tab navigates", async () => {
  history.replaceState(null, "", listAddress);
  fakeApi(session(), networkFailure);
  fakeRead(profilesUrl, json(200, profiles));
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Sair" }));
  await screen.findByRole("alert");

  await openNewProfile(user);

  expect(screen.queryByRole("alert")).toBeNull();
});

const posts = (requests: SentRequest[]) =>
  requests.filter(
    ({ url, method }) => url === profilesUrl && method === "POST",
  );

const nameField = () =>
  screen.getByLabelText<HTMLInputElement>("Nome do perfil");

const click = (user: UserEvent, name: string) =>
  user.click(screen.getByRole("button", { name }));

// #147-T06
test("goes back to the list on cancel", async () => {
  const { user, requests } = await openAt();
  await openNewProfile(user);
  await user.type(nameField(), "Vendedor");

  await click(user, "Cancelar");
  await click(user, "Descartar alterações");

  expect(tabNames()).toEqual(["Permissões"]);
  await waitFor(() => expect(location.hash).toBe(listAddress));
  expect(document.activeElement).toBe(heading("Permissões"));
  expect(posts(requests)).toHaveLength(0);
  await openNewProfile(user);
  expect(nameField().value).toBe("");
});

const newAddress = `${listAddress}/novo`;

// #147-T07
test("opens the form by its address", async () => {
  await openAt(newAddress);

  expect(tabNames()).toEqual(["Novo perfil"]);
  expect(nameField()).toBeDefined();
  expect(location.hash).toBe(newAddress);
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
async function openAnotherTab(user: UserEvent) {
  const area = menuButton("Gerenciamento");
  if (area.getAttribute("aria-expanded") === "false") await user.click(area);
  await user.click(menuButton("Permissões"));
}

const panel = () => screen.getByRole("tabpanel");

/** A second tab of Permissões, with its own form. */
async function openSecondForm(user: UserEvent) {
  await openAnotherTab(user);
  await openNewProfile(user);
}

const selectedTab = () => screen.getByRole("tab", { selected: true });

// #147-T08
test("goes to the tab that already shows the form of the address", async () => {
  const { user } = await openAt();
  await openNewProfile(user);
  await openAnotherTab(user);
  expect(tabNames()).toEqual(["Novo perfil", "Permissões"]);

  await goTo(newAddress);

  expect(tabNames()).toEqual(["Novo perfil", "Permissões"]);
  expect(selectedTab().textContent).toBe("Novo perfil");
});

// #147-T09
test("warns that a screen without a form has no new record address", async () => {
  history.replaceState(null, "", "#/comercial/clientes/novo");
  fakeApi(session());
  render(<App />);

  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Esta tela não existe. Confira o endereço ou escolha uma tela no menu.",
  );
  expect(screen.queryByRole("tab")).toBeNull();
});

const refusal =
  "Você não tem permissão para fazer isso. Se precisar, fale com o responsável pelo sistema.";

// #147-T10
test("refuses the form to someone who only reads", async () => {
  const { user } = await openAt(newAddress, "leitor");

  expect(heading("Novo perfil")).toBeDefined();
  expect(screen.getByText(refusal)).toBeDefined();
  expect(screen.queryByLabelText("Nome do perfil")).toBeNull();
  await click(user, "Voltar para a lista");

  expect(await screen.findByRole("table")).toBeDefined();
});

const group = (name: string) => screen.getByRole("group", { name });

const levelOf = (screenName: string, level: string) =>
  within(group(screenName)).getByRole<HTMLInputElement>("radio", {
    name: level,
  });

const screenNames = [
  "Usuários",
  "Permissões",
  "Veículos",
  "Clientes",
  "Renovações",
  "Contas a Pagar",
];

// #147-T11
test("starts with every screen denied", async () => {
  await openAt(newAddress);

  const headings = screen
    .getAllByRole("heading", { level: 3 })
    .map((area) => area.textContent);
  expect(headings).toEqual(["Gerenciamento", "Comercial", "Financeiro"]);
  const groups = screen
    .getAllByRole("group")
    .map((fieldset) => fieldset.querySelector("legend")!.textContent);
  expect(groups).toEqual(screenNames);
  for (const name of screenNames) {
    expect(levelOf(name, "Negado").checked).toBe(true);
  }
});

const areaSelect = (area: string) =>
  within(
    screen.getByRole("heading", { level: 3, name: area }).parentElement!,
  ).getByLabelText<HTMLSelectElement>("Mudar todas desta área para");

const commercialMessage =
  "Telas de Comercial marcadas como Leitor. Salve o perfil para confirmar.";

async function setCommercialToReader(user: UserEvent) {
  await user.selectOptions(areaSelect("Comercial"), "Leitor");
}

// #147-T12
test("changes every screen of an area", async () => {
  const { user, requests } = await openAt(newAddress);

  await setCommercialToReader(user);

  for (const name of screenNames) {
    const inArea = name === "Clientes" || name === "Renovações";
    expect(levelOf(name, inArea ? "Leitor" : "Negado").checked).toBe(true);
  }
  expect(screen.getByRole("status").textContent).toBe(commercialMessage);
  expect(posts(requests)).toHaveLength(0);
});

// #147-T35
test("says which area each area selector is of", async () => {
  await openAt(newAddress);

  for (const area of ["Gerenciamento", "Comercial", "Financeiro"]) {
    expect(descriptionOf(areaSelect(area))).toBe(area);
  }
});

// #147-T13
test("shows that the screens of an area have different levels", async () => {
  const { user } = await openAt(newAddress);
  await setCommercialToReader(user);
  expect(areaSelect("Comercial").value).toBe("leitor");

  await user.click(levelOf("Clientes", "Editor"));

  expect(areaSelect("Comercial").selectedOptions[0].textContent).toBe(
    "Escolha",
  );
  expect(screen.queryByText(commercialMessage)).toBeNull();
});

const seller = profile("Vendedor", 0, 2);

const created = () => json(201, { ...seller, levels: [], version: "1" });

const save = (user: UserEvent) => click(user, "Salvar perfil");

async function fillSeller(user: UserEvent) {
  await user.type(nameField(), "Vendedor");
  await user.type(screen.getByLabelText("Descrição (opcional)"), "Comercial");
  await setCommercialToReader(user);
}

/** Opens the form; `answers` answer the requests sent after the session. */
async function openForm(...answers: Parameters<typeof fakeApi>) {
  history.replaceState(null, "", newAddress);
  const requests = fakeApi(session(), ...answers);
  fakeRead(profilesUrl, json(200, [...profiles, seller]));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByLabelText("Nome do perfil");
  return { user, requests };
}

const savedMessage = "Perfil Vendedor salvo.";

// #147-T14
test("saves the profile with the chosen levels", async () => {
  const { user, requests } = await openForm(created());
  await fillSeller(user);

  await save(user);

  expect(await screen.findByText(savedMessage)).toBeDefined();
  const [sent, ...more] = posts(requests);
  expect(more).toHaveLength(0);
  const reader = ["comercial/clientes", "comercial/renovacoes"];
  expect(sent.body).toEqual({
    name: "Vendedor",
    description: "Comercial",
    levels: catalog.areas
      .flatMap((area) => area.screens)
      .map(({ key }) => ({
        screen: key,
        level: reader.includes(key) ? "leitor" : "negado",
      })),
  });
  expect(await screen.findByRole("table")).toBeDefined();
  expect(rowOf("Vendedor")).toBeDefined();
  expect(document.activeElement).toBe(heading("Permissões"));
});

async function saveSeller(user: UserEvent) {
  await user.type(nameField(), "Vendedor");
  await save(user);
  await screen.findByText(savedMessage);
}

// #147-T15
test("removes the saved notice when the person moves on", async () => {
  const { user } = await openForm(created(), created());
  await openAnotherTab(user);
  await user.click(screen.getByRole("tab", { name: "Novo perfil" }));
  await saveSeller(user);

  await user.click(screen.getAllByRole("tab")[1]);
  expect(screen.queryByText(savedMessage)).toBeNull();

  await openNewProfile(user);
  await saveSeller(user);
  await openNewProfile(user);
  expect(screen.queryByText(savedMessage)).toBeNull();
});

const refusedFields = (errors: Record<string, string[]>) =>
  json(400, {
    code: "validation_failed",
    message: "Alguns campos precisam ser corrigidos.",
    errors,
  });

const nameError = "Dê um nome ao perfil.";
const levelsError =
  "Esta tela não existe mais no sistema. Atualize a página e tente de novo.";
const oneField = "Falta corrigir 1 campo. Ele está destacado abaixo.";

const descriptionOf = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");

// #147-T16
test("shows the error of the API below the field", async () => {
  const { user } = await openForm(refusedFields({ name: [nameError] }));
  await user.type(screen.getByLabelText("Descrição (opcional)"), "Comercial");
  await user.click(levelOf("Clientes", "Editor"));

  await save(user);

  expect((await screen.findByRole("alert")).textContent).toBe(oneField);
  expect(nameField().getAttribute("aria-invalid")).toBe("true");
  expect(descriptionOf(nameField())).toBe(nameError);
  expect(document.activeElement).toBe(nameField());
  expect(
    screen.getByLabelText<HTMLInputElement>("Descrição (opcional)").value,
  ).toBe("Comercial");
  expect(levelOf("Clientes", "Editor").checked).toBe(true);
});

// #147-T17
test("says how many fields need fixing", async () => {
  const { user } = await openForm(
    refusedFields({ name: [nameError], levels: [levelsError] }),
  );

  await save(user);

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Falta corrigir 2 campos. Eles estão destacados abaixo.",
  );
  expect(document.activeElement).toBe(nameField());
});

// #147-T18
test("removes the message when the field is fixed", async () => {
  const { user } = await openForm(refusedFields({ name: [nameError] }));
  await save(user);
  await screen.findByRole("alert");

  await user.type(nameField(), "V");

  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByText(nameError)).toBeNull();
});

// #147-T19
test("takes the person to the levels when only they have an error", async () => {
  const { user } = await openForm(refusedFields({ levels: [levelsError] }));

  await save(user);

  expect((await screen.findByRole("alert")).textContent).toBe(oneField);
  const title = screen.getByRole("heading", { name: "Níveis de acesso" });
  expect(within(title.parentElement!).getByText(levelsError)).toBeDefined();
  expect(document.activeElement).toBe(title);
});

// #147-T20
test("keeps what was typed when the profile cannot be saved", async () => {
  const { user } = await openForm(networkFailure, created());
  await fillSeller(user);

  await save(user);

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe(noAnswerMessage);
  // Just above the buttons.
  expect(alert.nextElementSibling?.textContent).toContain("Salvar perfil");
  expect(nameField().value).toBe("Vendedor");
  expect(levelOf("Clientes", "Leitor").checked).toBe(true);
  await save(user);
  expect(await screen.findByText(savedMessage)).toBeDefined();
});

// #147-T21
test("sends the profile once and does not leave while saving", async () => {
  const { user, requests } = await openForm(noAnswerYet);

  await save(user);
  await save(user);
  await click(user, "Cancelar");

  expect(posts(requests)).toHaveLength(1);
  expect(tabNames()).toEqual(["Novo perfil"]);
  for (const name of ["Salvar perfil", "Cancelar"]) {
    expect(
      screen.getByRole("button", { name }).getAttribute("aria-disabled"),
    ).toBe("true");
  }
});

const forbidden = () => json(403, { code: "forbidden", message: refusal });

const meWith = (level: string, others: Record<string, string> = {}) =>
  json(200, me("Ana Souza", { "gerenciamento/permissoes": level, ...others }));

const readsOfMe = (requests: SentRequest[]) =>
  requests.filter(({ url }) => url === "/api/v1/me").length;

// #147-T22
test("keeps the form of who lost the level and reads the menu again", async () => {
  const { user, requests } = await openForm(forbidden());
  await fillSeller(user);
  fakeRead("/api/v1/me", meWith("leitor"));
  expect(readsOfMe(requests)).toBe(1);

  await save(user);

  expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  await waitFor(() => expect(readsOfMe(requests)).toBe(2));
  expect(nameField().value).toBe("Vendedor");
  expect(levelOf("Clientes", "Leitor").checked).toBe(true);
});

const denied =
  "Você não tem acesso a esta tela. Se precisar dela, fale com o responsável pelo sistema.";

// #147-T23
test("shows that the screen cannot be opened anymore", async () => {
  const { user } = await openForm(forbidden());
  fakeRead("/api/v1/me", meWith("negado", { "comercial/clientes": "leitor" }));

  await save(user);

  expect(await screen.findByText(denied)).toBeDefined();
  expect(screen.queryByLabelText("Nome do perfil")).toBeNull();
  expect(screen.queryByRole("button", { name: "Gerenciamento" })).toBeNull();
});

// #147-T24
test("reads the menu after saving without clearing the other tabs", async () => {
  history.replaceState(null, "", newAddress);
  fakeApi(session(), created());
  fakeRead(
    "/api/v1/me",
    meWith("gerenciador"),
    meWith("gerenciador", { "comercial/clientes": "leitor" }),
  );
  fakeRead(profilesUrl, json(200, profiles));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByLabelText("Nome do perfil");
  await openSecondForm(user);
  await user.type(within(panel()).getByLabelText("Nome do perfil"), "Outro");
  await user.click(screen.getAllByRole("tab")[0]);
  expect(screen.queryByRole("button", { name: "Comercial" })).toBeNull();
  await user.type(within(panel()).getByLabelText("Nome do perfil"), "Vendedor");

  await click(user, "Salvar perfil");

  expect(
    await screen.findByRole("button", { name: "Comercial" }),
  ).toBeDefined();
  await user.click(
    screen.getByRole("tab", { name: "Novo perfil (não salvo)" }),
  );
  expect(
    within(panel()).getByLabelText<HTMLInputElement>("Nome do perfil").value,
  ).toBe("Outro");
});

// #147-T25
test("keeps the menu when reading it again fails", async () => {
  const { user, requests } = await openForm(created());
  fakeRead("/api/v1/me", networkFailure);

  await saveSeller(user);

  await waitFor(() => expect(readsOfMe(requests)).toBe(2));
  expect(screen.getByRole("button", { name: "Gerenciamento" })).toBeDefined();
  expect(screen.getByText(savedMessage)).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

// #147-T26
test("keeps what was typed when switching tabs", async () => {
  const { user } = await openForm();
  await openAnotherTab(user);
  await user.click(screen.getByRole("tab", { name: "Novo perfil" }));
  await user.type(nameField(), "Vendedor");
  await user.type(screen.getByLabelText("Descrição (opcional)"), "Comercial");
  await user.click(levelOf("Clientes", "Editor"));

  await user.click(screen.getByRole("tab", { name: "Permissões" }));
  await user.click(
    screen.getByRole("tab", { name: "Novo perfil (não salvo)" }),
  );

  expect(nameField().value).toBe("Vendedor");
  expect(
    screen.getByLabelText<HTMLInputElement>("Descrição (opcional)").value,
  ).toBe("Comercial");
  expect(levelOf("Clientes", "Editor").checked).toBe(true);
});

const listOf = (...names: string[]) =>
  json(
    200,
    names.map((name) => profile(name)),
  );

const shownProfiles = () =>
  Array.from(
    panel().querySelectorAll(".profile-name"),
    (name) => name.textContent,
  );

/** Leaves the tab of the list for another one and comes back. */
async function leaveAndReturn(user: UserEvent) {
  await openAnotherTab(user);
  await user.click(screen.getAllByRole("tab")[0]);
}

// #147-T27
test("reads the list again when the person returns to its tab", async () => {
  const { user } = await openAt();
  await screen.findByRole("table");
  let answer!: (response: Response) => void;
  const delayed = () =>
    new Promise<Response>((resolve) => {
      answer = resolve;
    });
  // The other tab reads first; the return is the one that waits.
  fakeRead(profilesUrl, listOf("Antigo"), delayed);

  await leaveAndReturn(user);

  expect(shownProfiles()).toEqual(["Financeiro", "Gerenciador"]);
  await act(async () =>
    answer(Response.json([profile("Financeiro"), profile("Vendedor")])),
  );
  expect(shownProfiles()).toEqual(["Financeiro", "Vendedor"]);
});

// #147-T28
test("keeps the list when reading it again fails", async () => {
  const { user } = await openAt();
  await screen.findByRole("table");
  fakeRead(profilesUrl, json(200, profiles), networkFailure, listOf("Novo"));

  await leaveAndReturn(user);

  const alert = await within(panel()).findByRole("alert");
  expect(alert.textContent).toBe(noAnswerMessage);
  expect(shownProfiles()).toEqual(["Financeiro", "Gerenciador"]);
  expect(
    alert.compareDocumentPosition(within(panel()).getByRole("table")),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  await click(user, "Tentar de novo");
  await waitFor(() => expect(shownProfiles()).toEqual(["Novo"]));
  expect(screen.queryByRole("alert")).toBeNull();
});

// #147-T29
test("discards a list that arrives late", async () => {
  const { user } = await openAt();
  await screen.findByRole("table");
  const answers: ((response: Response) => void)[] = [];
  const delayed = () =>
    new Promise<Response>((resolve) => answers.push(resolve));
  await openAnotherTab(user);
  fakeRead(profilesUrl, delayed);
  const [first, second] = screen.getAllByRole("tab");
  await user.click(first);
  await user.click(second);
  await user.click(first);
  // The first and the last are of this tab: one left it before the answer.
  expect(answers).toHaveLength(3);

  await act(async () => answers[2](Response.json([profile("Novo")])));
  await act(async () => answers[0](Response.json([profile("Antigo")])));

  expect(shownProfiles()).toEqual(["Novo"]);
});

// #147-T32
test("removes the error when a later reading works", async () => {
  const { user } = await openAt();
  await screen.findByRole("table");
  fakeRead(profilesUrl, json(200, profiles), networkFailure, listOf("Novo"));
  await leaveAndReturn(user);
  await within(panel()).findByRole("alert");

  await user.click(screen.getAllByRole("tab")[1]);
  await user.click(screen.getAllByRole("tab")[0]);

  await waitFor(() => expect(shownProfiles()).toEqual(["Novo"]));
  expect(within(panel()).queryByRole("alert")).toBeNull();
});

// #147-T33
test.each([
  ["an address that does not exist", "#/comercial/inexistente"],
  ["the address of Home", "#/"],
])("keeps the address of the form after %s", async (_, hash) => {
  const { user } = await openAt();
  await openNewProfile(user);
  await waitFor(() => expect(location.hash).toBe(newAddress));

  await goTo(hash);

  expect(tabNames()).toEqual(["Novo perfil"]);
  expect(location.hash).toBe(newAddress);
});

// #147-T34
test("keeps the saved notice in the tab that saved", async () => {
  let answer!: (response: Response) => void;
  const delayed = () =>
    new Promise<Response>((resolve) => {
      answer = resolve;
    });
  let failSignOut!: (reason: Error) => void;
  const pendingSignOut = () =>
    new Promise<Response>((_, reject) => {
      failSignOut = reject;
    });
  const { user } = await openForm(pendingSignOut, delayed);
  await openAnotherTab(user);
  await user.click(screen.getByRole("tab", { name: "Novo perfil" }));
  await click(user, "Sair");
  await user.type(nameField(), "Vendedor");
  await save(user);
  await user.click(screen.getByRole("tab", { name: "Permissões" }));
  await act(async () => failSignOut(new TypeError("Failed to fetch")));
  await screen.findByText(noAnswerMessage);

  await act(async () => answer(await created()()));

  expect(screen.queryByText(savedMessage)).toBeNull();
  expect(screen.getByText(noAnswerMessage)).toBeDefined();
  const [saving, other] = screen.getAllByRole("tab");
  await user.click(saving);
  expect(screen.getByText(savedMessage)).toBeDefined();
  await user.click(other);
  await user.click(saving);
  expect(screen.queryByText(savedMessage)).toBeNull();
});
