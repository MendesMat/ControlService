import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { App } from "./App";
import { fakeApi, html, json, networkFailure } from "./testing/fakeApi";

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

const signedIn = json(200, {
  accessToken: "token-de-teste",
  expiresIn: 900,
  mustChangePassword: false,
});

async function submitSignIn(login = "admin", password = "admin123") {
  const user = userEvent.setup();
  render(<App />);
  if (login) await user.type(screen.getByLabelText("Login"), login);
  if (password) await user.type(screen.getByLabelText("Senha"), password);
  await user.click(screen.getByRole("button", { name: "Entrar" }));
  return user;
}

// #143-T01
test("shows the sign-in screen when the system opens", () => {
  render(<App />);

  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Entrar");
  expect(screen.getByText("Use o seu login e a sua senha.")).toBeDefined();
  expect(screen.getByLabelText("Login").getAttribute("type")).toBe("text");
  expect(screen.getByLabelText("Senha").getAttribute("type")).toBe("password");
  expect(screen.getByRole("button", { name: "Entrar" })).toBeDefined();
});

// #143-T02
test("shows the demo account", () => {
  render(<App />);

  const notice = screen.getByRole("complementary", { name: "Sobre esta demonstração" });

  expect(notice.textContent).toBe(
    "Ambiente de demonstração. Entre com o login admin e a senha admin123. Qualquer visitante usa esta conta: não cadastre dados reais.",
  );
});

// #143-T03
test("signs in with the right login and password", async () => {
  const requests = fakeApi(signedIn);

  await submitSignIn();

  expect(await screen.findByRole("button", { name: "Sair" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Control Service");
  expect(screen.queryByLabelText("Login")).toBeNull();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    url: "/api/v1/auth/sign-in",
    method: "POST",
    body: { login: "admin", password: "admin123" },
  });
});

// #143-T04
test.each([
  [401, "invalid_credentials", "Login ou senha incorretos."],
  [403, "account_inactive", "Este acesso está desativado. Fale com o responsável pelo sistema."],
  [429, "locked_out", "Muitas tentativas sem sucesso. Aguarde 15 minutos e tente de novo."],
  [429, "locked_out", "Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente de novo."],
  [500, "unexpected_error", "Não foi possível concluir a operação. Tente de novo em alguns minutos."],
])("shows the API message when sign-in is refused (%i %s: %s)", async (status, code, message) => {
  fakeApi(json(status, { status, code, message }));

  await submitSignIn();

  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(screen.queryByRole("button", { name: "Sair" })).toBeNull();
});

// #143-T05
test("keeps what was typed when sign-in is refused", async () => {
  fakeApi(json(401, { code: "invalid_credentials", message: "Login ou senha incorretos." }));

  await submitSignIn("ana.souza", "senha-errada");
  await screen.findByRole("alert");

  expect(screen.getByLabelText<HTMLInputElement>("Login").value).toBe("ana.souza");
  expect(screen.getByLabelText<HTMLInputElement>("Senha").value).toBe("senha-errada");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Entrar" }).disabled).toBe(false);
});

// #143-T06
test("shows the generic message when the API does not answer", async () => {
  fakeApi(networkFailure);

  await submitSignIn();

  expect((await screen.findByRole("alert")).textContent).toBe(noAnswerMessage);
});

// #143-T07
test("shows the generic message when the answer is not in the API format", async () => {
  fakeApi(html(502));

  await submitSignIn();

  expect((await screen.findByRole("alert")).textContent).toBe(noAnswerMessage);
});
