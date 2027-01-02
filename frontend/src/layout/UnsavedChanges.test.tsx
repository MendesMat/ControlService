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

const dialog = () => screen.getByRole("dialog", { name: askTitle });

// #148-T04
test("asks before closing a tab with changes", async () => {
  const { user } = await openForm();
  await user.type(nameField(), "Vendedor");

  await user.click(closeButton());

  expect(dialog().querySelector("p")!.textContent).toBe(
    "As alterações em “Novo perfil” ainda não foram salvas e serão perdidas.",
  );
  expect(document.activeElement).toBe(button("Continuar editando"));
  expect(button("Descartar alterações")).toBeDefined();
  expect(tabNames()).toEqual(["Novo perfil (não salvo)"]);
});

/** The form with everything filled, the question open. */
async function askToCloseFilledForm() {
  const form = await openForm();
  await form.user.type(nameField(), "Vendedor");
  await form.user.type(descriptionField(), "Comercial");
  await form.user.click(levelOf("Clientes", "Editor"));
  await form.user.click(closeButton());
  return form;
}

function expectFilledFormWithFocusOnClose() {
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(tabNames()).toEqual(["Novo perfil (não salvo)"]);
  expect(nameField().value).toBe("Vendedor");
  expect(descriptionField().value).toBe("Comercial");
  expect(levelOf("Clientes", "Editor").checked).toBe(true);
  expect(document.activeElement).toBe(closeButton());
}

// #148-T05
test("keeps everything when the person goes on editing", async () => {
  const { user } = await askToCloseFilledForm();

  await click(user, "Continuar editando");

  expectFilledFormWithFocusOnClose();
});

// #148-T06
test("goes on editing with Esc", async () => {
  const { user } = await askToCloseFilledForm();

  await user.keyboard("{Escape}");

  expectFilledFormWithFocusOnClose();
  await user.click(closeButton());
  expect(dialog()).toBeDefined();
});

// #148-T07
test("closes the tab when the person discards", async () => {
  const { user } = await openForm();
  await openListTab(user);
  await user.click(screen.getByRole("tab", { name: "Novo perfil" }));
  await user.type(nameField(), "Vendedor");
  await user.click(closeButton());

  await click(user, "Descartar alterações");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(tabNames()).toEqual(["Permissões"]);
  const neighbor = screen.getByRole("tab", { name: "Permissões" });
  expect(neighbor.getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(neighbor);
});

// #148-T08
test("asks when closing with Delete", async () => {
  const { user } = await openForm();
  await user.type(nameField(), "Vendedor");
  const tab = screen.getByRole("tab");
  act(() => tab.focus());

  await user.keyboard("{Delete}");

  expect(dialog()).toBeDefined();
  await click(user, "Continuar editando");
  expect(tabNames()).toEqual(["Novo perfil (não salvo)"]);
  expect(document.activeElement).toBe(tab);
});

// #148-T09
test("asks when closing a tab that is not the active one", async () => {
  const { user } = await openForm();
  await user.type(nameField(), "Vendedor");
  await openListTab(user);
  const selected = () =>
    screen.getByRole("tab", { selected: true }).textContent;

  await user.click(closeButton());

  expect(dialog()).toBeDefined();
  expect(selected()).toBe("Permissões");
  await click(user, "Descartar alterações");
  expect(tabNames()).toEqual(["Permissões"]);
  expect(selected()).toBe("Permissões");
});

// #148-T10
test("asks when cancelling with changes", async () => {
  const { user, requests } = await openForm();
  await user.type(nameField(), "Vendedor");

  await click(user, "Cancelar");

  expect(dialog()).toBeDefined();
  await click(user, "Continuar editando");
  expect(nameField().value).toBe("Vendedor");
  expect(document.activeElement).toBe(button("Cancelar"));

  await click(user, "Cancelar");
  await click(user, "Descartar alterações");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(tabNames()).toEqual(["Permissões"]);
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { level: 1, name: "Permissões" }),
    ),
  );
  expect(posts(requests)).toHaveLength(0);
  await user.click(await screen.findByRole("button", { name: "Novo perfil" }));
  expect(nameField().value).toBe("");
  expect(tabNames()).toEqual(["Novo perfil"]);
});

function posts(requests: SentRequest[]) {
  return requests.filter(
    ({ url, method }) => url === profilesUrl && method === "POST",
  );
}

// #148-T11
test("cancels without asking when nothing changed", async () => {
  const { user } = await openForm();

  await click(user, "Cancelar");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(await screen.findByRole("table")).toBeDefined();
});

// #148-T12
test("does not close a tab while it saves", async () => {
  const { user } = await openForm(noAnswerYet);
  await openListTab(user);
  await user.click(screen.getByRole("tab", { name: "Novo perfil" }));
  await user.type(nameField(), "Vendedor");
  await click(user, "Salvar perfil");

  expect(closeButton().getAttribute("aria-disabled")).toBe("true");
  await user.click(closeButton());
  act(() => screen.getAllByRole("tab")[0].focus());
  await user.keyboard("{Delete}");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(tabNames()).toEqual(["Novo perfil (não salvo)", "Permissões"]);
  const other = closeButton("Permissões");
  expect(other.getAttribute("aria-disabled")).toBeNull();
  await user.click(other);
  expect(tabNames()).toEqual(["Novo perfil (não salvo)"]);
});

const saved = json(201, { id: "vendedor", name: "Vendedor" });

/** Types the name of a profile and saves it. */
async function saveSeller(user: UserEvent) {
  await user.type(nameField(), "Vendedor");
  await click(user, "Salvar perfil");
}

// #148-T13
test("removes the mark after saving", async () => {
  const { user } = await openForm(saved);

  await saveSeller(user);

  expect(await screen.findByText("Perfil Vendedor salvo.")).toBeDefined();
  await waitFor(() => expect(tabNames()).toEqual(["Permissões"]));
  await user.click(closeButton("Permissões"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
});

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

// #148-T14
test("keeps the mark when saving is not possible", async () => {
  const { user } = await openForm(networkFailure);

  await saveSeller(user);

  expect(await screen.findByText(noAnswerMessage)).toBeDefined();
  expect(tabNames()).toEqual(["Novo perfil (não salvo)"]);
  await waitFor(() =>
    expect(closeButton().getAttribute("aria-disabled")).toBeNull(),
  );
  await user.click(closeButton());
  expect(dialog()).toBeDefined();
});

// #148-T15
test("removes the mark when the screen cannot be opened anymore", async () => {
  const { user } = await openForm(
    json(403, { code: "forbidden", message: "Sem permissão." }),
  );
  fakeRead(
    "/api/v1/me",
    json(200, me("Ana Souza", { "gerenciamento/permissoes": "negado" })),
  );

  await saveSeller(user);

  expect(
    await screen.findByText(
      "Você não tem acesso a esta tela. Se precisar dela, fale com o responsável pelo sistema.",
    ),
  ).toBeDefined();
  // The mark goes in the render that follows the one that took the form away.
  await waitFor(() => expect(tabNames()).toEqual(["Novo perfil"]));
  await user.click(closeButton());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
});

const signOutRequests = (requests: SentRequest[]) =>
  requests.filter(({ url }) => url === signOutUrl);

const signOutQuestion = () =>
  screen.getByRole("dialog", { name: "Sair com alterações não salvas?" });

/** A form with changes, another tab active, and Sair clicked. */
async function askToSignOut(...answers: Answer[]) {
  const form = await openForm(...answers);
  await form.user.type(nameField(), "Vendedor");
  await openListTab(form.user);
  await click(form.user, "Sair");
  return form;
}

// #148-T16
test("asks before signing out with changes", async () => {
  const { requests } = await askToSignOut();

  expect(signOutQuestion().querySelector("p")!.textContent).toBe(
    "Algumas abas têm alterações que ainda não foram salvas. Se você sair agora, elas serão perdidas.",
  );
  expect(document.activeElement).toBe(button("Continuar aqui"));
  expect(button("Sair sem salvar")).toBeDefined();
  expect(signOutRequests(requests)).toHaveLength(0);
});

// #148-T17
test("stays in the system when the person goes on", async () => {
  const { user, requests } = await askToSignOut();

  await click(user, "Continuar aqui");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(signOutRequests(requests)).toHaveLength(0);
  expect(tabNames()).toEqual(["Novo perfil (não salvo)", "Permissões"]);
  expect(document.activeElement).toBe(button("Sair"));
  await user.click(screen.getByRole("tab", { name: /Novo perfil/ }));
  expect(nameField().value).toBe("Vendedor");
});

// #148-T18
test("signs out when the person confirms", async () => {
  const { user, requests } = await askToSignOut(noContent);

  await click(user, "Sair sem salvar");

  expect(await screen.findByText("Você saiu do sistema.")).toBeDefined();
  expect(signOutRequests(requests)).toHaveLength(1);
  await waitFor(() => expect(leavingWarns()).toBe(false));
});

// #148-T19
test("keeps the form when signing out fails", async () => {
  const { user } = await askToSignOut(networkFailure);

  await click(user, "Sair sem salvar");

  expect(await screen.findByText(noAnswerMessage)).toBeDefined();
  await user.click(screen.getByRole("tab", { name: /Novo perfil/ }));
  expect(nameField().value).toBe("Vendedor");
  expect(tabNames()).toEqual(["Novo perfil (não salvo)", "Permissões"]);
});

// #148-T20
test("does not sign out while a tab saves", async () => {
  let answer!: (response: Response) => void;
  const delayed = () =>
    new Promise<Response>((resolve) => {
      answer = resolve;
    });
  const { user, requests } = await openForm(delayed, noContent);
  await saveSeller(user);

  expect(button("Sair").getAttribute("aria-disabled")).toBe("true");
  await click(user, "Sair");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(signOutRequests(requests)).toHaveLength(0);
  await act(async () => answer(await saved()));
  expect(button("Sair").getAttribute("aria-disabled")).toBeNull();
  await click(user, "Sair");
  expect(await screen.findByText("Você saiu do sistema.")).toBeDefined();
});

/** Whether the browser would warn before closing or reloading the page. */
function leavingWarns() {
  const leaving = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(leaving);
  return leaving.defaultPrevented;
}

// #148-T21
test("makes the browser warn when leaving the page", async () => {
  const { user } = await openForm(noAnswerYet);
  await user.type(nameField(), "Vendedor");
  expect(leavingWarns()).toBe(true);

  await click(user, "Salvar perfil");

  expect(leavingWarns()).toBe(true);
});

// #148-T22
test("does not make the browser warn without changes", async () => {
  const { user } = await openForm(saved, noContent);
  expect(leavingWarns()).toBe(false);

  await user.type(nameField(), "Vendedor");
  await click(user, "Cancelar");
  await click(user, "Descartar alterações");
  expect(leavingWarns()).toBe(false);

  await user.click(await screen.findByRole("button", { name: "Novo perfil" }));
  await saveSeller(user);
  await screen.findByText("Perfil Vendedor salvo.");
  expect(leavingWarns()).toBe(false);

  await click(user, "Sair");
  await screen.findByText("Você saiu do sistema.");
  expect(leavingWarns()).toBe(false);
});
