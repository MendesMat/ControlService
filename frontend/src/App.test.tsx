import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { App } from "./App";
import {
  fakeApi,
  html,
  json,
  networkFailure,
  noAnswerYet,
  noContent,
} from "./testing/fakeApi";
import { fakeLocks } from "./testing/fakeLocks";

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

beforeEach(fakeLocks);

/** The answer to the refresh that the page sends when it opens. */
const noSession = json(401, {
  code: "session_expired",
  message: "Sua sessão terminou.",
});

/** Opens the system without a session and waits for the sign-in screen. */
async function openSignIn() {
  render(<App />);
  await screen.findByLabelText("Login");
}

const signedIn = json(200, {
  userId: "ana",
  accessToken: "token-de-teste",
  expiresIn: 900,
  mustChangePassword: false,
});

async function submitSignIn(login = "admin", password = "admin123") {
  const user = userEvent.setup();
  await openSignIn();
  if (login) await user.type(screen.getByLabelText("Login"), login);
  if (password) await user.type(screen.getByLabelText("Senha"), password);
  await user.click(screen.getByRole("button", { name: "Entrar" }));
  return user;
}

/** The message a screen reader announces with the field, when the field is marked as invalid. */
function fieldError(label: string) {
  const field = screen.getByLabelText(label);
  if (field.getAttribute("aria-invalid") !== "true") return null;
  const id = field.getAttribute("aria-describedby") ?? "";
  return document.getElementById(id)?.textContent ?? null;
}

async function signInAndOut() {
  const user = await submitSignIn();
  await user.click(await screen.findByRole("button", { name: "Sair" }));
}

/** What had the focus at the first moment the screen title was on the page. */
function focusWhenTitleAppears(text: string) {
  return new Promise<Element | null>((resolve) => {
    const observer = new MutationObserver(() => {
      if (document.querySelector("h1")?.textContent !== text) return;
      observer.disconnect();
      resolve(document.activeElement);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

// #143-T01
test("shows the sign-in screen when the system opens", async () => {
  fakeApi(noSession);
  await openSignIn();

  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Entrar");
  expect(screen.getByText("Use o seu login e a sua senha.")).toBeDefined();
  expect(screen.getByLabelText("Login").getAttribute("type")).toBe("text");
  expect(screen.getByLabelText("Senha").getAttribute("type")).toBe("password");
  expect(screen.getByRole("button", { name: "Entrar" })).toBeDefined();
});

// #143-T02
test("shows the demo account", async () => {
  fakeApi(noSession);
  await openSignIn();

  const notice = screen.getByRole("complementary", {
    name: "Sobre esta demonstração",
  });

  expect(notice.textContent).toBe(
    "Ambiente de demonstração. Entre com o login admin e a senha admin123. Qualquer visitante usa esta conta: não cadastre dados reais.",
  );
});

// #143-T03
test("signs in with the right login and password", async () => {
  const requests = fakeApi(noSession, signedIn);

  await submitSignIn();

  expect(await screen.findByRole("button", { name: "Sair" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Olá, Ana",
  );
  expect(screen.queryByLabelText("Login")).toBeNull();
  expect(requests).toHaveLength(4);
  expect(requests[1]).toMatchObject({
    url: "/api/v1/auth/sign-in",
    method: "POST",
    body: { login: "admin", password: "admin123" },
  });
});

// #143-T04
test.each([
  [401, "invalid_credentials", "Login ou senha incorretos."],
  [
    403,
    "account_inactive",
    "Este acesso está desativado. Fale com o responsável pelo sistema.",
  ],
  [
    429,
    "locked_out",
    "Muitas tentativas sem sucesso. Aguarde 15 minutos e tente de novo.",
  ],
  [
    429,
    "locked_out",
    "Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente de novo.",
  ],
  [
    500,
    "unexpected_error",
    "Não foi possível concluir a operação. Tente de novo em alguns minutos.",
  ],
])(
  "shows the API message when sign-in is refused (%i %s: %s)",
  async (status, code, message) => {
    fakeApi(noSession, json(status, { status, code, message }));

    await submitSignIn();

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.queryByRole("button", { name: "Sair" })).toBeNull();
  },
);

// #143-T05
test("keeps what was typed when sign-in is refused", async () => {
  fakeApi(
    noSession,
    json(401, {
      code: "invalid_credentials",
      message: "Login ou senha incorretos.",
    }),
  );

  await submitSignIn("ana.souza", "senha-errada");
  await screen.findByRole("alert");

  expect(screen.getByLabelText<HTMLInputElement>("Login").value).toBe(
    "ana.souza",
  );
  expect(screen.getByLabelText<HTMLInputElement>("Senha").value).toBe(
    "senha-errada",
  );
  expect(
    screen
      .getByRole("button", { name: "Entrar" })
      .getAttribute("aria-disabled"),
  ).toBeNull();
});

// #143-T06
test("shows the generic message when the API does not answer", async () => {
  fakeApi(noSession, networkFailure);

  await submitSignIn();

  expect((await screen.findByRole("alert")).textContent).toBe(noAnswerMessage);
});

// #143-T07
test("shows the generic message when the answer is not in the API format", async () => {
  fakeApi(noSession, html(502));

  await submitSignIn();

  expect((await screen.findByRole("alert")).textContent).toBe(noAnswerMessage);
});

// #143-T08
test("asks for the login and the password when they are blank", async () => {
  const requests = fakeApi(noSession);

  await submitSignIn("", "");

  expect(fieldError("Login")).toBe("Informe o login.");
  expect(fieldError("Senha")).toBe("Informe a senha.");
  expect(requests).toHaveLength(1);
});

// #143-T09
test("takes the person to the first field with an error", async () => {
  fakeApi(noSession);
  const user = userEvent.setup();
  await openSignIn();

  await user.type(screen.getByLabelText("Login"), "admin{Enter}");

  expect(fieldError("Login")).toBeNull();
  expect(fieldError("Senha")).toBe("Informe a senha.");
  expect(document.activeElement).toBe(screen.getByLabelText("Senha"));
});

// #143-T10
test("removes the field message when the field is filled", async () => {
  const user = await submitSignIn("", "");

  await user.type(screen.getByLabelText("Login"), "a");

  expect(fieldError("Login")).toBeNull();
  expect(screen.queryByText("Informe o login.")).toBeNull();
  expect(fieldError("Senha")).toBe("Informe a senha.");
});

// #143-T11
test("ignores spaces before and after the login", async () => {
  const requests = fakeApi(noSession, signedIn);

  await submitSignIn(" admin ");

  expect(requests[1].body).toMatchObject({ login: "admin" });
});

// #143-T11
test("treats a login made of spaces as blank", async () => {
  const requests = fakeApi(noSession);

  await submitSignIn("   ");

  expect(fieldError("Login")).toBe("Informe o login.");
  expect(requests).toHaveLength(1);
});

// #143-T12
test("sends the password with the spaces typed", async () => {
  const requests = fakeApi(noSession, signedIn);

  await submitSignIn("admin", " admin123 ");

  expect(requests[1].body).toMatchObject({ password: " admin123 " });
});

// #143-T13
test("prevents a second submission while waiting for the answer", async () => {
  const requests = fakeApi(noSession, noAnswerYet, noAnswerYet);

  const user = await submitSignIn();
  const button = screen.getByRole("button", { name: "Entrar" });
  await user.click(button);
  await user.type(screen.getByLabelText("Senha"), "{Enter}");

  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(requests).toHaveLength(2);
});

// #143-T14
test("signs out of the system", async () => {
  const requests = fakeApi(noSession, signedIn, noContent);

  await signInAndOut();

  expect((await screen.findByRole("status")).textContent).toBe(
    "Você saiu do sistema.",
  );
  expect(screen.getByRole("button", { name: "Entrar" })).toBeDefined();
  expect(requests[4]).toMatchObject({
    url: "/api/v1/auth/sign-out",
    method: "POST",
  });
  expect(requests[4].headers.get("Authorization")).toBe(
    "Bearer token-de-teste",
  );
});

// #143-T17
test("focuses the title of the sign-in screen when opening and after signing out", async () => {
  fakeApi(noSession, signedIn, noContent);
  const title = () => screen.getByRole("heading", { name: "Entrar" });
  const user = userEvent.setup();
  await openSignIn();
  expect(document.activeElement).toBe(title());

  await user.type(screen.getByLabelText("Login"), "admin");
  await user.type(screen.getByLabelText("Senha"), "admin123{Enter}");
  await user.click(await screen.findByRole("button", { name: "Sair" }));
  await screen.findByRole("status");

  expect(document.activeElement).toBe(title());
});

// #191-T01
test("focuses the title as soon as the screen appears", async () => {
  fakeApi(noSession);
  const focused = focusWhenTitleAppears("Entrar");

  await openSignIn();

  expect(await focused).toBe(screen.getByRole("heading", { name: "Entrar" }));
});

// #143-T20
test("focuses the title of the system after signing in", async () => {
  fakeApi(noSession, signedIn);

  await submitSignIn();
  const title = await screen.findByRole("heading", { name: "Olá, Ana" });

  expect(document.activeElement).toBe(title);
});

// #143-T21
test("prevents a second sign-out while waiting for the answer", async () => {
  const requests = fakeApi(noSession, signedIn, noAnswerYet, noAnswerYet);
  const user = await submitSignIn();
  const button = await screen.findByRole("button", { name: "Sair" });

  await user.click(button);
  await user.click(button);

  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(requests).toHaveLength(5);
});

// #143-T22
test("keeps the focus on the button when sign-in is refused", async () => {
  fakeApi(
    noSession,
    json(401, {
      code: "invalid_credentials",
      message: "Login ou senha incorretos.",
    }),
  );

  await submitSignIn();
  await screen.findByRole("alert");

  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Entrar" }),
  );
});

// #143-T23
test("shows the generic message when an unexpected error happens", async () => {
  fakeApi(noSession, json(200, null));

  await submitSignIn();

  expect((await screen.findByRole("alert")).textContent).toBe(noAnswerMessage);
});

// #143-T24
test("removes the previous notice when a field is left blank", async () => {
  fakeApi(
    noSession,
    json(401, {
      code: "invalid_credentials",
      message: "Login ou senha incorretos.",
    }),
  );
  const user = await submitSignIn();
  await screen.findByRole("alert");

  await user.clear(screen.getByLabelText("Senha"));
  await user.click(screen.getByRole("button", { name: "Entrar" }));

  expect(screen.queryByText("Login ou senha incorretos.")).toBeNull();
  expect(fieldError("Senha")).toBe("Informe a senha.");
});

// #143-T25
test("identifies the fields to the browser", async () => {
  fakeApi(noSession);
  await openSignIn();
  const login = screen.getByLabelText("Login");
  const password = screen.getByLabelText("Senha");

  expect(login.getAttribute("autocomplete")).toBe("username");
  expect(login.getAttribute("autocapitalize")).toBe("off");
  expect(password.getAttribute("autocomplete")).toBe("current-password");
});
