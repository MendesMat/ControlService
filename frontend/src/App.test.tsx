import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { App } from "./App";
import { fakeApi, json } from "./testing/fakeApi";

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
