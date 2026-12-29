import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, expect, test } from "vitest";
import { App } from "./App";
import {
  fakeApi,
  json,
  networkFailure,
  noAnswerYet,
} from "./testing/fakeApi";
import { fakeLocks } from "./testing/fakeLocks";

beforeEach(fakeLocks);

const resumed = json(200, {
  accessToken: "token-retomado",
  expiresIn: 900,
  mustChangePassword: false,
});

const title = () => screen.getByRole("heading", { level: 1 }).textContent;

// #144-T01
test("resumes the session when the page opens", async () => {
  const requests = fakeApi(resumed);

  render(<App />);

  expect(await screen.findByRole("button", { name: "Sair" })).toBeDefined();
  expect(title()).toBe("Control Service");
  expect(screen.queryByLabelText("Login")).toBeNull();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    url: "/api/v1/auth/refresh",
    method: "POST",
  });
});

const sessionEndedMessage =
  "Sua sessão terminou. Entre de novo para continuar. Suas abas continuam abertas.";

const sessionExpired = json(401, {
  code: "session_expired",
  message: sessionEndedMessage,
});

// #144-T02
test("shows the sign-in screen without a notice when there is no session", async () => {
  fakeApi(sessionExpired);

  render(<App />);

  expect(await screen.findByLabelText("Login")).toBeDefined();
  expect(title()).toBe("Entrar");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
});

// #144-T03
test("shows that it is loading while checking the session", () => {
  fakeApi(noAnswerYet);

  render(<App />);

  expect(title()).toBe("Control Service");
  expect(screen.getByText("Carregando…")).toBeDefined();
  expect(screen.queryByLabelText("Login")).toBeNull();
});

// #144-T04
test("warns when opening that the account was deactivated", async () => {
  const message =
    "Este acesso está desativado. Fale com o responsável pelo sistema.";
  fakeApi(json(401, { code: "account_inactive", message }));

  render(<App />);

  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(title()).toBe("Entrar");
});

// #144-T05
test.each([
  [
    "no answer",
    networkFailure,
    "Não foi possível concluir agora. Verifique a internet e tente de novo.",
  ],
  [
    "429 locked_out",
    json(429, {
      code: "locked_out",
      message:
        "Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente de novo.",
    }),
    "Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente de novo.",
  ],
  [
    "500 unexpected_error",
    json(500, {
      code: "unexpected_error",
      message:
        "Não foi possível concluir a operação. Tente de novo em alguns minutos.",
    }),
    "Não foi possível concluir a operação. Tente de novo em alguns minutos.",
  ],
])(
  "warns when opening that the session could not be checked (%s)",
  async (_, answer, message) => {
    fakeApi(answer);

    render(<App />);

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(title()).toBe("Entrar");
  },
);

// #144-T06
test("renews only once when the page asks twice at the same time", async () => {
  const requests = fakeApi(resumed);

  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await screen.findByRole("button", { name: "Sair" });

  expect(requests).toHaveLength(1);
});
