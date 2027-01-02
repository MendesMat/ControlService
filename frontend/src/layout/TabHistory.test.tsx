import { act, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { fakeDevice } from "../testing/fakeDevice";
import { fakeLocks } from "../testing/fakeLocks";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { App } from "../App";
import {
  fakeApi,
  fakeRead,
  json,
  noContent,
  type SentRequest,
} from "../testing/fakeApi";
import { catalog, me } from "../testing/menu";
import { areaButton, screenButton, session } from "../testing/system";
import {
  brunoAddress,
  field,
  findBox,
  findLink,
  heading,
  heldAnswer,
  listAddress,
  openRecord,
  openUsers,
  record,
  save,
  saved,
  searchUrl,
  summary,
  tabNames,
} from "../testing/userRecord";

beforeEach(() => {
  fakeLocks();
  fakeDevice();
  localStorage.clear();
});

const backButton = (destination: string) =>
  screen.queryByRole("button", { name: `Voltar para ${destination}` });

// #152-T01
test("shows the back button with its destination", async () => {
  const { actor } = await openUsers();
  const link = await findLink("Bruno Lima");
  expect(screen.queryByRole("button", { name: /^Voltar para/ })).toBeNull();

  await actor.click(link);

  expect(backButton("Usuários")?.title).toBe("Voltar para Usuários");
});

const queryBack = () =>
  screen.queryByRole("button", { name: /^Voltar para (?!a lista)/ });

const click = (actor: UserEvent, name: string) =>
  actor.click(screen.getByRole("button", { name }));

/** Only the screen being seen: the list stays, hidden, behind a record. */
const panel = () => within(screen.getByRole("tabpanel"));

/** Opens Bruno Lima from the list, as a person does. */
async function openFromList(actor: UserEvent) {
  await actor.click(await findLink("Bruno Lima"));
  await findBox("Vendedor");
}

// #152-T02
test("goes back to the list by the button", async () => {
  const { actor } = await openUsers();
  await openFromList(actor);

  await click(actor, "Voltar para Usuários");

  expect(tabNames()).toEqual(["Usuários"]);
  expect(document.activeElement).toBe(heading("Usuários"));
  expect(location.hash).toBe(listAddress);
  expect(queryBack()).toBeNull();
});

const profilesUrl = "/api/v1/permission-profiles";
const profilesAddress = "#/gerenciamento/permissoes";
const sellerId = "0192f1a2-1b4d-7e8f-a0c3-5d6e7f8a9b0c";

const seller = {
  id: sellerId,
  name: "Vendedor",
  description: "Equipe comercial",
  isSystem: false,
  levels: catalog.areas.flatMap((area) =>
    area.screens.map(({ key }) => ({ screen: key, level: "negado" })),
  ),
  createdAt: "2026-09-12T12:58:00Z",
  createdByName: "Admin",
  updatedAt: "2026-09-21T01:41:00Z",
  updatedByName: "Bruno Lima",
  version: "318",
};

/** Opens Permissões for a Manager; `answers` answer what is sent, in order. */
async function openProfiles(...answers: Parameters<typeof fakeApi>) {
  history.replaceState(null, "", profilesAddress);
  fakeApi(session(), ...answers);
  fakeRead(
    "/api/v1/me",
    json(200, me("Ana Souza", { "gerenciamento/permissoes": "gerenciador" })),
  );
  fakeRead(
    profilesUrl,
    json(200, [{ ...seller, userCount: 0, grantedCount: 0, screenCount: 6 }]),
  );
  fakeRead(`${profilesUrl}/${sellerId}`, json(200, seller));
  const actor = userEvent.setup();
  render(<App />);
  await screen.findByRole("tab");
  return actor;
}

const showsSeller = () =>
  waitFor(() => expect(tabNames()).toEqual(["Vendedor"]));

async function duplicateSeller(actor: UserEvent) {
  await actor.click(await findLink("Vendedor"));
  await showsSeller();
  await click(actor, "Duplicar perfil");
  await screen.findByDisplayValue("Cópia de Vendedor");
}

// #152-T03
test("goes back one screen at a time", async () => {
  const actor = await openProfiles();
  await duplicateSeller(actor);

  await click(actor, "Voltar para Vendedor");

  expect(await screen.findByDisplayValue("Vendedor")).toBeDefined();
  expect(location.hash).toBe(`${profilesAddress}/${sellerId}`);

  await click(actor, "Voltar para Permissões");

  expect(tabNames()).toEqual(["Permissões"]);
  expect(location.hash).toBe(profilesAddress);
  expect(queryBack()).toBeNull();
});

// #152-T04
test("has no back button on a record opened directly", async () => {
  const { actor } = await openRecord();
  expect(queryBack()).toBeNull();

  await click(actor, "Cancelar");

  expect(heading("Usuários")).toBeDefined();
  expect(queryBack()).toBeNull();

  await actor.keyboard("{Control>}");
  await actor.click(await findLink("Bruno Lima"));
  await actor.keyboard("{/Control}");
  await findBox("Vendedor");

  expect(tabNames()).toEqual(["Usuários", "Bruno Lima"]);
  expect(queryBack()).toBeNull();

  await click(actor, "Cancelar");

  expect(heading("Usuários")).toBeDefined();
  expect(queryBack()).toBeNull();
});

async function chooseUsers(actor: UserEvent) {
  const area = areaButton("Gerenciamento");
  if (area.getAttribute("aria-expanded") === "false") await actor.click(area);
  await actor.click(screenButton("Usuários"));
}

const tab = (position: number) => screen.getAllByRole("tab")[position];

// #152-T05
test("keeps one history for each tab", async () => {
  const { actor } = await openUsers();
  await openFromList(actor);
  await chooseUsers(actor);
  await actor.click(await panel().findByRole("link", { name: "Bruno Lima" }));
  await panel().findByRole("checkbox", { name: /Vendedor/ });

  await click(actor, "Voltar para Usuários");

  expect(tabNames()).toEqual(["Bruno Lima", "Usuários"]);
  await actor.click(tab(0));
  expect(heading("Bruno Lima")).toBeDefined();
  expect(queryBack()).not.toBeNull();
});

const userPage = (page: number) =>
  json(200, { items: [summary], page, pageSize: 10, totalCount: 25 });

const searchField = () => field("Buscar por nome, login ou CPF");

const statusField = () => field("Situação");

/** Searches "silva" among everyone and goes to the second page. */
async function searchSecondPage(actor: UserEvent, requests: SentRequest[]) {
  fakeRead(searchUrl, userPage(1));
  await actor.selectOptions(statusField(), "all");
  await actor.type(searchField(), "silva");
  // The search waits for the person to stop typing (USR-43).
  await waitFor(() =>
    expect(requests.at(-1)?.body).toMatchObject({ search: "silva" }),
  );
  await screen.findByText("Página 1 de 3");
  fakeRead(searchUrl, userPage(2));
  await click(actor, "Próxima");
  await screen.findByText("Página 2 de 3");
}

const searched = { search: "silva", status: "all", page: 2 };

// #152-T06
test("keeps the search, the filter and the page on the way back", async () => {
  const { actor, requests } = await openUsers();
  await findLink("Bruno Lima");
  await searchSecondPage(actor, requests);
  const searches = () => requests.filter(({ url }) => url === searchUrl);
  const before = searches().length;
  await openFromList(actor);
  expect(searches()).toHaveLength(before);
  const answer = heldAnswer();
  fakeRead(searchUrl, answer.answer);

  await click(actor, "Voltar para Usuários");

  expect(searches()).toHaveLength(before + 1);
  expect(searches()[before].body).toMatchObject(searched);
  expect(panel().getByRole("link", { name: "Bruno Lima" })).toBeDefined();
  expect(searchField().value).toBe("silva");
  expect(statusField().value).toBe("all");
  await answer.arrive(userPage(2));
});

// #152-T07
test("keeps the search after cancelling and after saving", async () => {
  const { actor, requests } = await openUsers({ answers: [saved()] });
  await findLink("Bruno Lima");
  await searchSecondPage(actor, requests);
  const lastSearch = () =>
    requests.filter(({ url }) => url === searchUrl).at(-1)?.body;

  await openFromList(actor);
  await click(actor, "Cancelar");

  expect(searchField().value).toBe("silva");
  expect(lastSearch()).toMatchObject(searched);

  await openFromList(actor);
  await save(actor);

  expect(
    await screen.findByText("Cadastro de Bruno Lima salvo."),
  ).toBeDefined();
  expect(searchField().value).toBe("silva");
  expect(statusField().value).toBe("all");
  expect(lastSearch()).toMatchObject(searched);
});

/**
 * The Back button of the browser, which the system answers by returning to the entry it left:
 * two moves. Without a step of the system to leave, nothing happens and the wait ends by time.
 */
async function browserBack() {
  await act(async () => {
    let moves = 0;
    await new Promise<void>((resolve) => {
      const done = () => {
        window.removeEventListener("popstate", count);
        resolve();
      };
      const count = () => ++moves === 2 && done();
      window.addEventListener("popstate", count);
      setTimeout(done, 3000);
      history.back();
    });
  });
}

/** Back at the list, without the button, and with nothing for the browser to reopen. */
async function showsOnlyTheList(name: string, address: string) {
  expect(heading(name)).toBeDefined();
  expect(queryBack()).toBeNull();

  await browserBack();

  expect(heading(name)).toBeDefined();
  expect(location.hash).toBe(address);
  expect(tabNames()).toEqual([name]);
}

const savingOrDeleting: [string, () => Promise<void>][] = [
  [
    "saving a record",
    async () => {
      const { actor } = await openUsers({ answers: [saved()] });
      await openFromList(actor);
      await save(actor);
      await screen.findByText("Cadastro de Bruno Lima salvo.");
      await showsOnlyTheList("Usuários", listAddress);
    },
  ],
  [
    "saving a copy",
    async () => {
      const actor = await openProfiles(json(201, { name: "Cópia" }));
      await duplicateSeller(actor);
      await click(actor, "Salvar perfil");
      await screen.findByText("Perfil Cópia salvo.");
      await showsOnlyTheList("Permissões", profilesAddress);
    },
  ],
  [
    "deleting",
    async () => {
      const actor = await openProfiles(noContent);
      await actor.click(await findLink("Vendedor"));
      await showsSeller();
      await click(actor, "Excluir perfil");
      await actor.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Excluir perfil",
        }),
      );
      await screen.findByText("Perfil Vendedor excluído.");
      await showsOnlyTheList("Permissões", profilesAddress);
    },
  ],
];

// #152-T08
test.each(savingOrDeleting)(
  "takes the form out of the history after %s",
  (_, scenario) => scenario(),
);

// #152-T09
test.each([
  ["Desativar usuário", "active", "Acesso de Bruno Lima desativado."],
  ["Reativar usuário", "inactive", "Acesso de Bruno Lima reativado."],
])(
  "takes the form out of the history after %s",
  async (button, status, message) => {
    const { actor } = await openUsers({
      level: "gerenciador",
      reads: [
        json(200, record({ status, deactivatedAt: "2026-09-25T12:00:00Z" })),
      ],
      answers: [saved()],
    });
    await openFromList(actor);

    await click(actor, button);
    const dialog = screen.queryByRole("dialog");
    if (dialog) {
      await actor.click(within(dialog).getByRole("button", { name: button }));
    }
    await screen.findByText(new RegExp(message));

    await showsOnlyTheList("Usuários", listAddress);
  },
);

// #152-T10
test.each([
  ["Cancelar", "editor"],
  ["Voltar para a lista", "leitor"],
])("takes the form out of the history with %s", async (button, level) => {
  const { actor } = await openUsers({ level });
  await actor.click(await findLink("Bruno Lima"));
  await screen.findByDisplayValue("Bruno Alves Lima");

  await click(actor, button);

  await showsOnlyTheList("Usuários", listAddress);
});

const askTitle = "Descartar as alterações?";
const typed = "Bruno Alves Lima Neto";

async function openAndType(actor: UserEvent) {
  await openFromList(actor);
  await actor.type(field("Nome completo"), " Neto");
}

const asks = () => screen.queryByRole("dialog", { name: askTitle });

// #152-T11
test("asks before going back with changes", async () => {
  const { actor } = await openUsers();
  await openAndType(actor);
  const back = screen.getByRole("button", { name: "Voltar para Usuários" });

  await actor.click(back);
  expect(asks()).not.toBeNull();
  await click(actor, "Continuar editando");

  expect(field("Nome completo").value).toBe(typed);
  expect(document.activeElement).toBe(back);

  await actor.click(back);
  await click(actor, "Descartar alterações");

  expect(heading("Usuários")).toBeDefined();
});

// #152-T12
test("does not go back while saving", async () => {
  const answer = heldAnswer();
  const { actor, requests } = await openUsers({ answers: [answer.answer] });
  await openFromList(actor);
  await save(actor);
  const back = screen.getByRole("button", { name: "Voltar para Usuários" });

  expect(back.getAttribute("aria-disabled")).toBe("true");
  await actor.click(back);
  await browserBack();

  expect(heading("Bruno Lima")).toBeDefined();
  expect(location.hash).toBe(brunoAddress);
  expect(requests.filter(({ method }) => method === "PUT")).toHaveLength(1);
  await answer.arrive(saved());
});

// #152-T13
test("goes back by the browser", async () => {
  const { actor } = await openUsers();
  await openFromList(actor);

  await browserBack();

  expect(heading("Usuários")).toBeDefined();
  expect(document.activeElement).toBe(heading("Usuários"));
  expect(location.hash).toBe(listAddress);
  expect(tabNames()).toEqual(["Usuários"]);
});

// #152-T14
test("asks when going back by the browser with changes", async () => {
  const { actor } = await openUsers();
  await openAndType(actor);

  await browserBack();

  expect(asks()).not.toBeNull();
  await click(actor, "Continuar editando");
  expect(field("Nome completo").value).toBe(typed);
  expect(location.hash).toBe(brunoAddress);

  await browserBack();

  expect(asks()).not.toBeNull();
});

// #152-T15
test("goes back only in the active tab", async () => {
  const { actor } = await openUsers({
    otherLevels: { "comercial/clientes": "editor" },
  });
  await openFromList(actor);
  await actor.click(areaButton("Comercial"));
  await actor.click(screenButton("Clientes"));

  await browserBack();

  expect(tabNames()).toEqual(["Bruno Lima", "Clientes"]);
  expect(screen.getByRole("tab", { selected: true }).textContent).toBe(
    "Clientes",
  );
  expect(location.hash).toBe("#/comercial/clientes");
});

// #152-T16
test("does nothing when the browser goes forward", async () => {
  const { actor } = await openUsers();
  await openFromList(actor);
  await browserBack();

  await act(async () => {
    history.forward();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  expect(heading("Usuários")).toBeDefined();
  expect(location.hash).toBe(listAddress);
  expect(tabNames()).toEqual(["Usuários"]);
  expect(queryBack()).toBeNull();
});
