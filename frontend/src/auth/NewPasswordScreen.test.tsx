import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import { fakeApi, json } from "../testing/fakeApi";
import { fakeLocks } from "../testing/fakeLocks";

beforeEach(fakeLocks);

const sessionExpired = json(401, {
  code: "session_expired",
  message:
    "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.",
});

const temporary = json(200, {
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
