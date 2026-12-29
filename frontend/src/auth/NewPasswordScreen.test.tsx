import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import {
  fakeApi,
  json,
  networkFailure,
  noAnswerYet,
  noContent,
} from "../testing/fakeApi";
import { fakeLocks } from "../testing/fakeLocks";

beforeEach(fakeLocks);

const sessionExpired = json(401, {
  code: "session_expired",
  message:
    "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.",
});

const temporary = json(200, {
  userId: "ana",
  accessToken: "token-temporario",
  expiresIn: 900,
  mustChangePassword: true,
});

const title = () => screen.getByRole("heading", { level: 1 });
const newPassword = () => screen.getByLabelText<HTMLInputElement>("Senha nova");
const confirmation = () =>
  screen.getByLabelText<HTMLInputElement>("Digite a senha de novo");
const saveButton = () =>
  screen.getByRole("button", { name: "Salvar senha e continuar" });

async function signInWithTemporaryPassword() {
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByLabelText("Login"), "ana.souza");
  await user.type(screen.getByLabelText("Senha"), "temporaria-1{Enter}");
  await screen.findByRole("heading", { name: "Crie uma senha nova" });
  return user;
}

// #144-T11
test("asks whoever signs in with a temporary password for a new one", async () => {
  fakeApi(sessionExpired, temporary);

  await signInWithTemporaryPassword();

  expect(document.activeElement).toBe(title());
  expect(
    screen.getByText(
      "Por segurança, a senha temporária precisa ser trocada antes de continuar.",
    ),
  ).toBeDefined();
  for (const field of [newPassword(), confirmation()]) {
    expect(field.type).toBe("password");
    expect(field.getAttribute("autocomplete")).toBe("new-password");
  }
  const hintId = newPassword().getAttribute("aria-describedby") ?? "";
  expect(document.getElementById(hintId)?.textContent).toBe(
    "Pelo menos 8 caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar.",
  );
  expect(saveButton()).toBeDefined();
  expect(screen.getByRole("button", { name: "Sair" })).toBeDefined();
});

const resumedTemporary = json(200, {
  userId: "ana",
  accessToken: "token-temporario",
  expiresIn: 900,
  mustChangePassword: true,
});

const changed = json(200, {
  userId: "ana",
  accessToken: "token-novo",
  expiresIn: 900,
  mustChangePassword: false,
});

// #144-T12
test("returns to the new password screen when the page is reloaded", async () => {
  fakeApi(resumedTemporary);

  render(<App />);

  expect(
    await screen.findByRole("heading", { name: "Crie uma senha nova" }),
  ).toBeDefined();
});

async function changePassword(password: string, repeated = password) {
  const user = await signInWithTemporaryPassword();
  await user.type(newPassword(), password);
  await user.type(confirmation(), repeated);
  await user.click(saveButton());
  return user;
}

const created = async () => (await screen.findByRole("status")).textContent;

// #144-T13
test("replaces the temporary password", async () => {
  const requests = fakeApi(sessionExpired, temporary, changed);

  await changePassword(" uma senha nova ");

  expect(await created()).toBe("Senha criada. Tudo pronto para começar.");
  expect(title().textContent).toBe("Control Service");
  expect(requests[2]).toMatchObject({
    url: "/api/v1/auth/change-password",
    method: "POST",
    body: {
      password: " uma senha nova ",
      passwordConfirmation: " uma senha nova ",
    },
  });
  expect(requests[2].headers.get("Authorization")).toBe(
    "Bearer token-temporario",
  );
});

// #144-T14
test("uses the new token after replacing the password", async () => {
  const requests = fakeApi(sessionExpired, temporary, changed, noContent);

  const user = await changePassword("uma senha nova");
  await created();
  await user.click(screen.getByRole("button", { name: "Sair" }));
  await screen.findByRole("heading", { name: "Entrar" });

  expect(requests[3].headers.get("Authorization")).toBe("Bearer token-novo");
});

const tooShort = "A senha precisa ter pelo menos 8 caracteres.";
const different = "As duas senhas não são iguais. Digite de novo.";

function refused(errors: Record<string, string[]>) {
  return json(400, {
    code: "validation_failed",
    message: "Alguns campos precisam ser corrigidos.",
    errors,
  });
}

/** The message a screen reader announces with the field, when the field is marked as invalid. */
function fieldError(field: HTMLInputElement, message: string) {
  if (field.getAttribute("aria-invalid") !== "true") return false;
  const ids = field.getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.some((id) => document.getElementById(id)?.textContent === message);
}

const bothRefused = refused({
  password: [tooShort, "Outra mensagem."],
  passwordConfirmation: [different],
});

// #144-T15
test("shows the API messages under the fields", async () => {
  fakeApi(sessionExpired, temporary, bothRefused);

  await changePassword("curta", "outra");
  await screen.findByText(tooShort);

  expect(fieldError(newPassword(), tooShort)).toBe(true);
  expect(fieldError(confirmation(), different)).toBe(true);
  expect(document.activeElement).toBe(newPassword());
  expect(
    screen.queryByText("Alguns campos precisam ser corrigidos."),
  ).toBeNull();
  expect(screen.queryByText("Outra mensagem.")).toBeNull();
});

// #144-T16
test("takes the person to the confirmation when only it has an error", async () => {
  fakeApi(
    sessionExpired,
    temporary,
    refused({ passwordConfirmation: [different] }),
  );

  await changePassword("uma senha nova", "outra senha");
  await screen.findByText(different);

  expect(document.activeElement).toBe(confirmation());
});

// #144-T17
test.each([
  ["Senha nova", newPassword, false, false],
  ["Digite a senha de novo", confirmation, true, false],
])(
  "removes the message when %s is corrected",
  async (_, field, passwordKeeps, confirmationKeeps) => {
    fakeApi(sessionExpired, temporary, bothRefused);
    const user = await changePassword("curta", "outra");
    await screen.findByText(tooShort);

    await user.type(field(), "a");

    expect(fieldError(newPassword(), tooShort)).toBe(passwordKeeps);
    expect(screen.queryByText(tooShort) !== null).toBe(passwordKeeps);
    expect(fieldError(confirmation(), different)).toBe(confirmationKeeps);
    expect(screen.queryByText(different) !== null).toBe(confirmationKeeps);
  },
);

// #144-T18
test("keeps what was typed when replacing the password fails", async () => {
  fakeApi(sessionExpired, temporary, networkFailure);

  await changePassword("uma senha nova", "outra senha");

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Não foi possível concluir agora. Verifique a internet e tente de novo.",
  );
  expect(newPassword().value).toBe("uma senha nova");
  expect(confirmation().value).toBe("outra senha");
  expect(saveButton().getAttribute("aria-disabled")).toBeNull();
});

// #144-T19
test("prevents a second submission while waiting for the answer", async () => {
  const requests = fakeApi(sessionExpired, temporary, noAnswerYet, noAnswerYet);

  const user = await changePassword("uma senha nova");
  await user.click(saveButton());

  expect(saveButton().getAttribute("aria-disabled")).toBe("true");
  expect(requests).toHaveLength(3);
});

const renewedTemporary = json(200, {
  userId: "ana",
  accessToken: "token-renovado",
  expiresIn: 900,
  mustChangePassword: true,
});

// #144-T20
test("renews the expired token and repeats the password change", async () => {
  const requests = fakeApi(
    sessionExpired,
    temporary,
    sessionExpired,
    renewedTemporary,
    changed,
  );

  await changePassword("uma senha nova");

  expect(await created()).toBe("Senha criada. Tudo pronto para começar.");
  expect(requests[3].url).toBe("/api/v1/auth/refresh");
  expect(requests[4].url).toBe("/api/v1/auth/change-password");
  expect(requests[4].body).toEqual(requests[2].body);
  expect(requests[4].headers.get("Authorization")).toBe(
    "Bearer token-renovado",
  );
});

const sessionEndedMessage =
  "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.";

// #144-T21
test("returns to the sign-in screen when the session ends", async () => {
  fakeApi(sessionExpired, temporary, sessionExpired, sessionExpired);

  await changePassword("uma senha nova");

  expect((await screen.findByRole("alert")).textContent).toBe(
    sessionEndedMessage,
  );
  expect(title().textContent).toBe("Entrar");
});

// #144-T22
test("returns to the sign-in screen when the account is deactivated", async () => {
  const message =
    "Este acesso está desativado. Fale com o responsável pelo sistema.";
  const requests = fakeApi(
    sessionExpired,
    temporary,
    json(401, { code: "account_inactive", message }),
  );

  await changePassword("uma senha nova");

  expect(await screen.findByRole("heading", { name: "Entrar" })).toBeDefined();
  expect(screen.getByRole("alert").textContent).toBe(message);
  expect(requests).toHaveLength(3);
});

// #144-T23
test("signs out from the new password screen", async () => {
  const requests = fakeApi(sessionExpired, temporary, noContent);

  const user = await signInWithTemporaryPassword();
  await user.click(screen.getByRole("button", { name: "Sair" }));

  expect((await screen.findByRole("status")).textContent).toBe(
    "Você saiu do sistema.",
  );
  expect(requests[2].url).toBe("/api/v1/auth/sign-out");
});

const signOutButton = () => screen.getByRole("button", { name: "Sair" });
const isBlocked = (button: HTMLElement) =>
  button.getAttribute("aria-disabled") === "true";

// #144-T29
test("prevents signing out while the password is being saved", async () => {
  const requests = fakeApi(sessionExpired, temporary, noAnswerYet);

  const user = await changePassword("uma senha nova");
  await user.click(signOutButton());

  expect(isBlocked(signOutButton())).toBe(true);
  expect(requests).toHaveLength(3);
});

// #144-T30
test("prevents replacing the password while the person is signing out", async () => {
  const requests = fakeApi(sessionExpired, temporary, noAnswerYet);
  const user = await signInWithTemporaryPassword();
  await user.type(newPassword(), "uma senha nova");
  await user.type(confirmation(), "uma senha nova");

  await user.click(signOutButton());
  await user.click(saveButton());

  expect(isBlocked(saveButton())).toBe(true);
  expect(requests).toHaveLength(3);
});

// #144-T31
test.each([
  ["replacing the password", saveButton],
  ["signing out", signOutButton],
])("releases both buttons when %s fails", async (_, button) => {
  fakeApi(sessionExpired, temporary, networkFailure);
  const user = await signInWithTemporaryPassword();

  await user.click(button());

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Não foi possível concluir agora. Verifique a internet e tente de novo.",
  );
  expect(isBlocked(saveButton())).toBe(false);
  expect(isBlocked(signOutButton())).toBe(false);
});

// #144-T32
test("enters the system when the password was already replaced in another tab", async () => {
  const message =
    "Sua senha já foi criada. Para trocá-la, fale com o responsável pelo sistema.";
  const requests = fakeApi(
    sessionExpired,
    temporary,
    sessionExpired,
    json(200, {
      userId: "ana",
      accessToken: "token-renovado",
      expiresIn: 900,
      mustChangePassword: false,
    }),
    json(403, { code: "forbidden", message }),
    noContent,
  );

  const user = await changePassword("uma senha nova");

  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(title().textContent).toBe("Control Service");
  await user.click(signOutButton());
  await screen.findByRole("heading", { name: "Entrar" });
  expect(requests[5].headers.get("Authorization")).toBe(
    "Bearer token-renovado",
  );
});

// #144-T33
test("returns to the sign-in screen when the renewal brings another person", async () => {
  const session = (userId: string) =>
    json(200, {
      userId,
      accessToken: `token-${userId}`,
      expiresIn: 900,
      mustChangePassword: true,
    });
  const requests = fakeApi(
    sessionExpired,
    session("ana"),
    sessionExpired,
    session("bruno"),
  );

  await changePassword("uma senha nova");

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.",
  );
  expect(title().textContent).toBe("Entrar");
  expect(requests).toHaveLength(4);
});
