import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import {
  json,
  networkFailure,
  noAnswerYet,
  noContent,
  type SentRequest,
} from "../testing/fakeApi";
import { fakeDevice } from "../testing/fakeDevice";
import { fakeDialog } from "../testing/fakeDialog";
import { fakeLocks } from "../testing/fakeLocks";
import {
  admin,
  brunoUrl,
  conflict,
  conflictMessage,
  field,
  findBox,
  heading,
  heldAnswer,
  openRecord,
  type Opening,
  record,
  tabNames,
} from "../testing/userRecord";

beforeEach(() => {
  fakeLocks();
  fakeDevice();
  fakeDialog();
  localStorage.clear();
});

const inactive = record({
  status: "inactive",
  deactivatedAt: "2026-09-21T01:41:00Z",
  deactivatedByName: "Ana Souza",
});

const actions = () =>
  ["Redefinir senha", "Desativar usuário", "Reativar usuário"].filter((name) =>
    screen.queryByRole("button", { name }),
  );

// #204-T01
test.each([
  ["gerenciador", record(), ["Redefinir senha", "Desativar usuário"]],
  ["gerenciador", inactive, ["Redefinir senha", "Reativar usuário"]],
  ["editor", record(), []],
  ["leitor", record(), []],
  ["gerenciador", admin, []],
])("offers the actions of the account to: %s", async (level, user, names) => {
  await openRecord({ level, reads: [json(200, user)] });

  expect(actions()).toEqual(names);
});

// #204-T02
test("does not offer to deactivate the own account", async () => {
  await openRecord({
    level: "gerenciador",
    reads: [json(200, record({ id: "ana" }))],
  });

  expect(actions()).toEqual(["Redefinir senha"]);
});

const posts = (requests: SentRequest[], action: string) =>
  requests.filter(({ url }) => url === `${brunoUrl}/${action}`);

const press = (actor: UserEvent, name: string) =>
  actor.click(screen.getByRole("button", { name }));

const openManaged = (opening: Opening = {}) =>
  openRecord({ level: "gerenciador", ...opening });

const answerDialog = (actor: UserEvent, name: string) =>
  actor.click(within(screen.getByRole("dialog")).getByRole("button", { name }));

// #204-T03
test("asks before deactivating", async () => {
  const { actor, requests } = await openManaged();

  await press(actor, "Desativar usuário");

  const dialog = screen.getByRole("dialog", {
    name: "Desativar este usuário?",
  });
  expect(
    within(dialog).getByText(
      "Bruno Lima não vai mais conseguir entrar no sistema. Você pode reativar depois.",
    ),
  ).toBeDefined();
  expect(document.activeElement).toBe(
    within(dialog).getByRole("button", { name: "Cancelar" }),
  );
  await answerDialog(actor, "Cancelar");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(posts(requests, "deactivate")).toEqual([]);
});

// #204-T04
test("warns that the changes will be discarded by deactivating", async () => {
  const { actor } = await openManaged();

  await actor.type(field("Rua"), " Nova");
  await press(actor, "Desativar usuário");

  expect(screen.getByRole("dialog").textContent).toContain(
    "Você pode reativar depois. As alterações não salvas neste cadastro serão descartadas.",
  );
});

const menuReads = (requests: SentRequest[]) =>
  requests.filter(({ url }) => url === "/api/v1/me").length;

// #204-T05
test("deactivates with the version that was read", async () => {
  const { actor, requests } = await openManaged({
    answers: [json(200, record({ status: "inactive" }))],
  });
  const readBefore = menuReads(requests);

  await press(actor, "Desativar usuário");
  await answerDialog(actor, "Desativar usuário");

  expect(
    await screen.findByText("Acesso de Bruno Lima desativado."),
  ).toBeDefined();
  expect(heading("Usuários")).toBeDefined();
  expect(posts(requests, "deactivate")).toHaveLength(1);
  expect(posts(requests, "deactivate")[0].headers.get("If-Match")).toBe(
    '"742"',
  );
  await waitFor(() => expect(menuReads(requests)).toBeGreaterThan(readBefore));
});

// #204-T06
test("reactivates without a question", async () => {
  const { actor, requests } = await openManaged({
    reads: [json(200, inactive)],
    answers: [json(200, record())],
  });
  const readBefore = menuReads(requests);

  await press(actor, "Reativar usuário");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(
    await screen.findByText(
      "Acesso de Bruno Lima reativado. A pessoa já pode entrar no sistema.",
    ),
  ).toBeDefined();
  expect(heading("Usuários")).toBeDefined();
  expect(posts(requests, "reactivate")).toHaveLength(1);
  expect(posts(requests, "reactivate")[0].headers.get("If-Match")).toBe(
    '"742"',
  );
  await waitFor(() => expect(menuReads(requests)).toBeGreaterThan(readBefore));
});

// #204-T07
test("asks before reactivating when something typed would be lost", async () => {
  const { actor, requests } = await openManaged({
    reads: [json(200, inactive)],
    answers: [json(200, record())],
  });
  await actor.type(field("Rua"), " Nova");

  await press(actor, "Reativar usuário");

  const dialog = screen.getByRole("dialog", {
    name: "Reativar este usuário?",
  });
  expect(
    within(dialog).getByText(
      "As alterações não salvas neste cadastro serão descartadas.",
    ),
  ).toBeDefined();
  await answerDialog(actor, "Cancelar");
  expect(field("Rua").value).toBe("Rua da Assembleia Nova");
  expect(posts(requests, "reactivate")).toEqual([]);

  await press(actor, "Reativar usuário");
  await answerDialog(actor, "Reativar usuário");

  await screen.findByText(/Acesso de Bruno Lima reativado/);
  expect(posts(requests, "reactivate")).toHaveLength(1);
});

const refused = (code: string, message: string) => json(409, { code, message });

// #204-T08
test("shows the refusal and keeps what was typed", async () => {
  const message = "Só é possível reativar um acesso desativado.";
  const { actor } = await openManaged({
    reads: [json(200, inactive)],
    answers: [refused("not_inactive", message)],
  });
  await actor.type(field("Rua"), " Nova");

  await press(actor, "Reativar usuário");
  await answerDialog(actor, "Reativar usuário");

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe(message);
  expect(alert.nextElementSibling?.textContent).toContain("Salvar usuário");
  expect(field("Rua").value).toBe("Rua da Assembleia Nova");
  for (const name of ["Salvar usuário", "Cancelar", "Reativar usuário"]) {
    expect(
      screen.getByRole("button", { name }).getAttribute("aria-disabled"),
    ).toBeNull();
  }
});

// #204-T09
test("warns of a conflict when deactivating", async () => {
  const { actor, requests } = await openManaged({
    reads: [
      json(200, record()),
      json(200, record({ displayName: "Bruno Souza", version: "800" })),
    ],
    answers: [conflict],
  });

  await press(actor, "Desativar usuário");
  await answerDialog(actor, "Desativar usuário");
  const dialog = await screen.findByRole("dialog", {
    name: "Outra pessoa alterou este cadastro",
  });
  expect(within(dialog).getByText(conflictMessage)).toBeDefined();
  await answerDialog(actor, "Recarregar");

  await findBox("Vendedor");
  expect(field("Nome de exibição").value).toBe("Bruno Souza");
  expect(posts(requests, "deactivate")).toHaveLength(1);
});

// #204-T10
test("accepts no other action while deactivating", async () => {
  const { actor, requests } = await openManaged({ answers: [noAnswerYet] });

  await press(actor, "Desativar usuário");
  await answerDialog(actor, "Desativar usuário");
  await press(actor, "Desativar usuário");
  await press(actor, "Salvar usuário");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(posts(requests, "deactivate")).toHaveLength(1);
  expect(requests.filter(({ method }) => method === "PUT")).toEqual([]);
  for (const name of [
    "Salvar usuário",
    "Cancelar",
    "Redefinir senha",
    "Desativar usuário",
    "Fechar aba Bruno Lima",
    "Sair",
  ]) {
    expect(
      screen.getByRole("button", { name }).getAttribute("aria-disabled"),
    ).toBe("true");
  }
});

const dialogOfReset = () =>
  screen.getByRole("dialog", { name: "Redefinir senha" });

// #204-T11
test("opens a window to reset the password", async () => {
  const { actor, requests } = await openManaged();

  await press(actor, "Redefinir senha");

  expect(
    within(dialogOfReset()).getByText(
      "A senha atual de Bruno Lima vai deixar de funcionar.",
    ),
  ).toBeDefined();
  expect(document.activeElement).toBe(field("Senha temporária"));
  await answerDialog(actor, "Cancelar");

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(posts(requests, "reset-password")).toEqual([]);
});

const resetDoneMessage =
  "Senha temporária de Bruno Lima definida. A pessoa vai criar a própria senha ao entrar.";

const openReset = async (opening: Opening = {}) => {
  const opened = await openManaged(opening);
  await press(opened.actor, "Redefinir senha");
  return opened;
};

// #204-T12
test("sets the temporary password without touching the record", async () => {
  const { actor, requests } = await openManaged({ answers: [noContent] });
  await actor.type(field("Rua"), " Nova");
  await press(actor, "Redefinir senha");

  await actor.type(field("Senha temporária"), "senha-temporaria-1{Enter}");

  expect(await screen.findByText(resetDoneMessage)).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();
  const [sent, ...others] = posts(requests, "reset-password");
  expect(others).toEqual([]);
  expect(sent.body).toEqual({ temporaryPassword: "senha-temporaria-1" });
  expect(sent.headers.get("If-Match")).toBeNull();
  expect(requests.filter(({ method }) => method === "PUT")).toEqual([]);
  expect(heading("Bruno Lima")).toBeDefined();
  expect(field("Rua").value).toBe("Rua da Assembleia Nova");
  expect(tabNames()).toEqual(["Bruno Lima (não salvo)"]);
});

const tooShort = "A senha precisa ter pelo menos 8 caracteres.";

const sendPassword = async (actor: UserEvent, password: string) => {
  await actor.type(field("Senha temporária"), password);
  await answerDialog(actor, "Redefinir senha");
};

// #204-T13
test("shows the error below the temporary password", async () => {
  const { actor } = await openReset({
    answers: [
      json(400, {
        code: "validation_failed",
        message: "Dados inválidos.",
        errors: { temporaryPassword: [tooShort] },
      }),
    ],
  });

  await sendPassword(actor, "curta");

  const message = await within(dialogOfReset()).findByText(tooShort);
  const input = field("Senha temporária");
  expect(input.getAttribute("aria-describedby")).toContain(message.id);
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe("curta");
  expect(screen.queryByRole("alert")).toBeNull();

  await actor.type(input, "x");

  expect(screen.queryByText(tooShort)).toBeNull();
});

const noAnswerText =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

// #204-T14
test("shows in the window why the password was not set", async () => {
  const { actor, requests } = await openReset({
    answers: [networkFailure, noContent],
  });

  await sendPassword(actor, "senha-temporaria-1");

  const alert = await within(dialogOfReset()).findByRole("alert");
  expect(alert.textContent).toBe(noAnswerText);
  expect(field("Senha temporária").value).toBe("senha-temporaria-1");

  await answerDialog(actor, "Redefinir senha");

  expect(await screen.findByText(resetDoneMessage)).toBeDefined();
  expect(posts(requests, "reset-password")).toHaveLength(2);
});

const isBusy = (button: HTMLElement) =>
  button.getAttribute("aria-disabled") === "true";

// #204-T15
test("sends the password only once", async () => {
  const { actor, requests } = await openReset({ answers: [noAnswerYet] });
  await sendPassword(actor, "senha-temporaria-1");

  await answerDialog(actor, "Redefinir senha");

  expect(posts(requests, "reset-password")).toHaveLength(1);
  for (const button of within(dialogOfReset()).getAllByRole("button")) {
    expect(isBusy(button)).toBe(true);
  }
  expect(field("Senha temporária").disabled).toBe(false);
  for (const name of ["Salvar usuário", "Fechar aba Bruno Lima", "Sair"]) {
    expect(isBusy(screen.getByRole("button", { name }))).toBe(true);
  }
});

// #204-T16
test("takes who resets the own password to the sign-in screen", async () => {
  const { actor } = await openReset({
    reads: [json(200, record({ id: "ana" }))],
    answers: [noContent],
  });
  const dialog = dialogOfReset();
  expect(
    within(dialog).getByText(
      "A sua senha atual vai deixar de funcionar, e você vai precisar entrar de novo. As alterações não salvas, em qualquer aba, serão perdidas.",
    ),
  ).toBeDefined();
  expect(
    within(dialog).getByText(
      "Pelo menos 8 caracteres. Você vai criar uma senha nova ao entrar.",
    ),
  ).toBeDefined();

  await sendPassword(actor, "senha-temporaria-1");

  expect(
    await screen.findByRole("heading", { level: 1, name: "Entrar" }),
  ).toBeDefined();
  expect(screen.getByRole("status").textContent).toBe(
    "Senha temporária definida. Entre com ela para criar a sua senha nova.",
  );
  expect(screen.queryByRole("alert")).toBeNull();
});

// #204-T18
test.each([
  ["set", noContent, "status", resetDoneMessage],
  ["not set", networkFailure, "alert", noAnswerText],
])(
  "tells above the buttons that the password was %s with the window closed",
  async (_, answer, role, message) => {
    const held = heldAnswer();
    const { actor } = await openReset({ answers: [held.answer] });
    await sendPassword(actor, "senha-temporaria-1");
    await actor.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();

    await held.arrive(answer);

    const notice = screen.getByText(message);
    expect(notice.getAttribute("role")).toBe(role);
    expect(notice.nextElementSibling?.textContent).toContain("Salvar usuário");
  },
);

// #204-T19
test.each([
  [
    "a refused password, by Cancelar",
    json(400, {
      code: "validation_failed",
      message: "Dados inválidos.",
      errors: { temporaryPassword: [tooShort] },
    }),
    tooShort,
    (actor: UserEvent) => answerDialog(actor, "Cancelar"),
  ],
  [
    "a failed sending, by Esc",
    networkFailure,
    noAnswerText,
    (actor: UserEvent) => actor.keyboard("{Escape}"),
  ],
])(
  "does not repeat in the record the error seen in the window: %s",
  async (_, answer, message, leave) => {
    const { actor } = await openReset({ answers: [answer] });
    await sendPassword(actor, "curta");
    await within(dialogOfReset()).findByText(message);

    await leave(actor);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(message)).toBeNull();
  },
);

// #204-T20
test("goes back to the field when the same password is refused again", async () => {
  const refusal = json(400, {
    code: "validation_failed",
    message: "Dados inválidos.",
    errors: { temporaryPassword: [tooShort] },
  });
  const { actor, requests } = await openReset({ answers: [refusal, refusal] });
  await sendPassword(actor, "curta");
  await within(dialogOfReset()).findByText(tooShort);

  await answerDialog(actor, "Redefinir senha");

  expect(posts(requests, "reset-password")).toHaveLength(2);
  await waitFor(() =>
    expect(document.activeElement).toBe(field("Senha temporária")),
  );
});

// #204-T21
test("does not show an old failure next to the password that was set", async () => {
  const { actor } = await openManaged({
    answers: [networkFailure, noContent],
  });
  await press(actor, "Salvar usuário");
  await screen.findByText(noAnswerText);

  await press(actor, "Redefinir senha");
  await sendPassword(actor, "senha-temporaria-1");

  expect(await screen.findByText(resetDoneMessage)).toBeDefined();
  expect(screen.queryByText(noAnswerText)).toBeNull();
});
