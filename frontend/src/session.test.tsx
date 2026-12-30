import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { App } from "./App";
import {
  fakeApi,
  fakeRead,
  json,
  networkFailure,
  noAnswerYet,
  noContent,
} from "./testing/fakeApi";
import { fakeLocks } from "./testing/fakeLocks";
import { catalog, me } from "./testing/menu";
import { session } from "./testing/system";

beforeEach(fakeLocks);

const resumed = json(200, {
  userId: "ana",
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
  expect(title()).toBe("Olá, Ana");
  expect(screen.queryByLabelText("Login")).toBeNull();
  expect(requests.map((request) => request.url)).toEqual([
    "/api/v1/auth/refresh",
    "/api/v1/me",
    "/api/v1/screens",
  ]);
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

  // Strict mode reads the menu twice, so only the renewals are counted.
  const renewals = requests.filter(
    (request) => request.url === "/api/v1/auth/refresh",
  );
  expect(renewals).toHaveLength(1);
});

const renewed = json(200, {
  userId: "ana",
  accessToken: "token-novo",
  expiresIn: 900,
  mustChangePassword: false,
});

async function openAndSignOut() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Sair" }));
  return user;
}

const farewell = async () => (await screen.findByRole("status")).textContent;

// #144-T07
test("renews the expired token before signing out", async () => {
  const requests = fakeApi(resumed, sessionExpired, renewed, noContent);

  await openAndSignOut();

  expect(await farewell()).toBe("Você saiu do sistema.");
  expect(requests.map((request) => request.url)).toEqual([
    "/api/v1/auth/refresh",
    "/api/v1/me",
    "/api/v1/screens",
    "/api/v1/auth/sign-out",
    "/api/v1/auth/refresh",
    "/api/v1/auth/sign-out",
  ]);
  expect(requests[5].headers.get("Authorization")).toBe("Bearer token-novo");
});

// #144-T08
test("signs out when the session has already ended on the server", async () => {
  const requests = fakeApi(resumed, sessionExpired, sessionExpired);

  await openAndSignOut();

  expect(await farewell()).toBe("Você saiu do sistema.");
  expect(requests).toHaveLength(5);
});

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

const signOutButton = () => screen.getByRole("button", { name: "Sair" });

// #144-T09
test("stays in the system when it cannot renew the token to sign out", async () => {
  fakeApi(resumed, sessionExpired, networkFailure);

  await openAndSignOut();

  expect((await screen.findByRole("alert")).textContent).toBe(noAnswerMessage);
  expect(signOutButton()).toBeDefined();
});

// #144-T10
test("allows signing out again after a failure", async () => {
  fakeApi(resumed, networkFailure, noContent);

  const user = await openAndSignOut();
  expect((await screen.findByRole("alert")).textContent).toBe(noAnswerMessage);
  expect(signOutButton().getAttribute("aria-disabled")).toBeNull();
  await user.click(signOutButton());

  expect(await farewell()).toBe("Você saiu do sistema.");
});

// #144-T34
test("signs out without ending the session of another person", async () => {
  const requests = fakeApi(session("ana"), sessionExpired, session("bruno"));

  await openAndSignOut();

  expect(await farewell()).toBe("Você saiu do sistema.");
  expect(requests.map((request) => request.url)).toEqual([
    "/api/v1/auth/refresh",
    "/api/v1/me",
    "/api/v1/screens",
    "/api/v1/auth/sign-out",
    "/api/v1/auth/refresh",
  ]);
});

/** What the other tabs of the browser send when someone signs in. */
function signInElsewhere(userId: string) {
  const otherTab = new BroadcastChannel("control-service:session");
  otherTab.postMessage({ userId });
  otherTab.close();
}

// #144-T37
test("returns to the sign-in screen when another person signs in on another tab", async () => {
  const requests = fakeApi(resumed);
  render(<App />);
  await screen.findByRole("button", { name: "Sair" });

  signInElsewhere("bruno");

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Outra pessoa entrou no sistema neste navegador. Entre de novo para continuar.",
  );
  expect(title()).toBe("Entrar");
  expect(requests).toHaveLength(3);
});

// #144-T38
test("stays in the system when the same person signs in on another tab", async () => {
  fakeApi(resumed);
  render(<App />);
  await screen.findByRole("button", { name: "Sair" });
  // Created after the channel of the page, so it receives the message after the page did.
  const witness = new BroadcastChannel("control-service:session");
  const delivered = new Promise((resolve) => (witness.onmessage = resolve));

  signInElsewhere("ana");
  await act(() => delivered);
  witness.close();

  expect(signOutButton()).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

/** What this tab tells the other tabs of the browser, from now on. */
function listenElsewhere() {
  const heard: unknown[] = [];
  const otherTab = new BroadcastChannel("control-service:session");
  otherTab.onmessage = ({ data }) => heard.push(data);
  return { heard, close: () => otherTab.close() };
}

// #145-T01
test("tells the other tabs on sign-in", async () => {
  fakeApi(sessionExpired, resumed);
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByLabelText("Login"), "ana.souza");
  const otherTabs = listenElsewhere();

  await user.type(screen.getByLabelText("Senha"), "senha-de-teste{Enter}");

  await vi.waitFor(() => expect(otherTabs.heard).toEqual([{ userId: "ana" }]));
  otherTabs.close();
});

// #145-T02
test("tells the other tabs when the new password is saved", async () => {
  const session = (mustChangePassword: boolean) =>
    json(200, {
      userId: "ana",
      accessToken: "token",
      expiresIn: 900,
      mustChangePassword,
    });
  fakeApi(session(true), session(false));
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByLabelText("Senha nova"), "frase-nova-1");
  await user.type(
    screen.getByLabelText("Digite a senha de novo"),
    "frase-nova-1",
  );
  const otherTabs = listenElsewhere();

  await user.click(
    screen.getByRole("button", { name: "Salvar senha e continuar" }),
  );

  await vi.waitFor(() => expect(otherTabs.heard).toEqual([{ userId: "ana" }]));
  otherTabs.close();
});

// #145-T03
test("tells the other tabs when the session is resumed", async () => {
  fakeApi(resumed);
  const otherTabs = listenElsewhere();

  render(<App />);

  await vi.waitFor(() => expect(otherTabs.heard).toEqual([{ userId: "ana" }]));
  otherTabs.close();
});

// #146-T21
test.each([
  ["session_expired", sessionEndedMessage],
  [
    "account_inactive",
    "Este acesso está desativado. Fale com o responsável pelo sistema.",
  ],
])(
  "discards a late answer of the previous person (%s)",
  async (code, message) => {
    fakeApi(
      session("ana"),
      sessionExpired,
      session("bruno"),
      // Only used if the late answer wrongly renews the session of Bruno.
      session("bruno"),
    );
    let answerAna = () => {};
    const late = () =>
      new Promise<Response>((resolve) => {
        answerAna = () =>
          resolve(Response.json({ code, message }, { status: 401 }));
      });
    fakeRead("/api/v1/me", late, json(200, me("Bruno Lima")));
    fakeRead("/api/v1/screens", sessionExpired, json(200, catalog));
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByLabelText("Login"), "bruno.lima");
    await user.type(screen.getByLabelText("Senha"), "senha-de-teste{Enter}");
    await screen.findByText("Bruno Lima");

    await act(async () => {
      answerAna();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(signOutButton()).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByLabelText("Login")).toBeNull();
  },
);

/** An answer that only arrives when the test releases it. */
function held(status: number, body: unknown) {
  let release = () => {};
  const answer = () =>
    new Promise<Response>((resolve) => {
      release = () =>
        resolve(
          new Response(body === null ? null : JSON.stringify(body), { status }),
        );
    });
  return { answer, release: () => release() };
}

const heldRefusal = () =>
  held(401, { code: "session_expired", message: sessionEndedMessage });

/** Lets a released answer, and all that follows from it, reach the page. */
const arrive = (release: () => void) =>
  act(async () => {
    release();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

/** Fills in the sign-in screen and sends it, without waiting for the person to enter. */
async function submitSignIn(
  user: ReturnType<typeof userEvent.setup>,
  login: string,
) {
  await user.type(await screen.findByLabelText("Login"), login);
  await user.type(screen.getByLabelText("Senha"), "senha-de-teste{Enter}");
}

async function signIn(
  user: ReturnType<typeof userEvent.setup>,
  login: string,
  name: string,
) {
  await submitSignIn(user, login);
  await screen.findByText(name);
}

function isStillSignedIn() {
  expect(signOutButton()).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByLabelText("Login")).toBeNull();
}

// #146-T23
test.each([
  ["another person", "bruno", "Bruno Lima", "bruno.lima"],
  ["the same person again", "ana", "Ana Souza", "ana.souza"],
])(
  "discards a late renewal of the previous session (%s enters)",
  async (_, userId, name, login) => {
    const late = heldRefusal();
    fakeApi(session("ana"), sessionExpired, late.answer, session(userId));
    fakeRead("/api/v1/me", sessionExpired, json(200, me(name)));
    fakeRead("/api/v1/screens", sessionExpired, json(200, catalog));
    const user = userEvent.setup();
    render(<App />);
    await submitSignIn(user, login);
    await arrive(late.release);
    await screen.findByText(name);

    isStillSignedIn();
  },
);

// #146-T24
test("discards a late answer to the repeated request of the previous person", async () => {
  const late = heldRefusal();
  fakeApi(session("ana"), session("ana"), session("bruno"));
  fakeRead(
    "/api/v1/me",
    sessionExpired,
    late.answer,
    json(200, me("Bruno Lima")),
  );
  fakeRead(
    "/api/v1/screens",
    sessionExpired,
    sessionExpired,
    json(200, catalog),
  );
  const user = userEvent.setup();
  render(<App />);
  await signIn(user, "bruno.lima", "Bruno Lima");

  await arrive(late.release);

  isStillSignedIn();
});

/** A third request of Ana waits for its turn to renew while another person comes in. */
async function renewalQueuedInTheSameTab() {
  const user = userEvent.setup();
  const oldScreens = heldRefusal();
  const first = heldRefusal();
  const second = heldRefusal();
  fakeApi(
    session("ana"),
    first.answer,
    second.answer,
    sessionExpired,
    session("bruno"),
  );
  fakeRead(
    "/api/v1/me",
    networkFailure,
    sessionExpired,
    json(200, me("Bruno Lima")),
  );
  fakeRead(
    "/api/v1/screens",
    oldScreens.answer,
    sessionExpired,
    json(200, catalog),
  );
  render(<App />);

  await user.click(
    await screen.findByRole("button", { name: "Tentar de novo" }),
  );
  await arrive(oldScreens.release);
  await arrive(first.release);
  await submitSignIn(user, "bruno.lima");
  await arrive(second.release);
  await screen.findByText("Bruno Lima");
}

async function renewalQueuedWithAnotherTab() {
  const user = userEvent.setup();
  const first = heldRefusal();
  const requests = fakeApi(
    session("ana"),
    first.answer,
    sessionExpired,
    session("bruno"),
  );
  fakeRead("/api/v1/me", sessionExpired, json(200, me("Bruno Lima")));
  fakeRead("/api/v1/screens", sessionExpired, json(200, catalog));
  render(<App />);
  // The menu only shows after the renewal, so what says that it was asked for is the request.
  await vi.waitFor(() => expect(requests).toHaveLength(4));

  signInElsewhere("carla");
  await submitSignIn(user, "bruno.lima");
  await arrive(first.release);
  await screen.findByText("Bruno Lima");
}

/** The repeated request of Ana is answered after she has signed in again. */
async function repeatedRequestOfTheSamePerson() {
  const user = userEvent.setup();
  const repeated = heldRefusal();
  fakeApi(session("ana"), session("ana"), session("ana"));
  fakeRead("/api/v1/me", sessionExpired, repeated.answer, json(200, me()));
  fakeRead(
    "/api/v1/screens",
    sessionExpired,
    sessionExpired,
    json(200, catalog),
  );
  render(<App />);

  await signIn(user, "ana.souza", "Ana Souza");
  await arrive(repeated.release);
}

// #146-T27
test.each([
  ["a renewal queued in the same tab", renewalQueuedInTheSameTab],
  ["a renewal queued with another tab", renewalQueuedWithAnotherTab],
  ["a repeated request of the same person", repeatedRequestOfTheSamePerson],
])("discards what was asked before leaving a session (%s)", async (_, run) => {
  await run();

  isStillSignedIn();
});

// #146-T28
test("discards a late sign-out of the previous session", async () => {
  const user = userEvent.setup();
  const signOut = held(204, null);
  fakeApi(session("ana"), signOut.answer, session("bruno"));
  fakeRead("/api/v1/me", json(200, me()), json(200, me("Bruno Lima")));
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Sair" }));

  signInElsewhere("carla");
  await signIn(user, "bruno.lima", "Bruno Lima");
  await arrive(signOut.release);

  isStillSignedIn();
  expect(screen.queryByRole("status")).toBeNull();
});

const renewedAna = () =>
  held(200, {
    userId: "ana",
    accessToken: "token-atrasado",
    expiresIn: 900,
    mustChangePassword: false,
  });

/** The renewal of Ana is in progress when another person signs in, and succeeds after that. */
async function renewalInProgress() {
  const late = renewedAna();
  const requests = fakeApi(session("ana"), late.answer);
  fakeRead("/api/v1/me", sessionExpired);
  render(<App />);
  await vi.waitFor(() => expect(requests).toHaveLength(4));
  return { requests, renewalArrives: () => arrive(late.release) };
}

/** The renewal of Ana waits for its turn when another person signs in, and succeeds after that. */
async function renewalQueued() {
  const first = heldRefusal();
  const queued = renewedAna();
  const requests = fakeApi(session("ana"), first.answer, queued.answer);
  fakeRead("/api/v1/me", sessionExpired);
  fakeRead("/api/v1/screens", sessionExpired);
  render(<App />);
  await vi.waitFor(() => expect(requests).toHaveLength(4));

  const renewalArrives = async () => {
    await arrive(first.release);
    await arrive(queued.release);
  };
  return { requests, renewalArrives };
}

// #179-T01
test.each([
  ["a renewal in progress", renewalInProgress],
  ["a renewal queued behind another", renewalQueued],
])(
  "discards, without telling the other tabs, a late successful renewal (%s)",
  async (_, open) => {
    const { requests, renewalArrives } = await open();
    const otherTabs = listenElsewhere();
    signInElsewhere("bruno");
    await screen.findByLabelText("Login");

    await renewalArrives();

    expect(title()).toBe("Entrar");
    expect(screen.getByRole("alert").textContent).toBe(
      "Outra pessoa entrou no sistema neste navegador. Entre de novo para continuar.",
    );
    expect(otherTabs.heard).toEqual([{ userId: "bruno" }]);
    // AUTH-41: nothing of the previous person is repeated; the renewal is the last request.
    expect(requests.at(-1)!.url).toBe("/api/v1/auth/refresh");
    otherTabs.close();
  },
);

// #179-T02
test("waits for the renewal in progress before sending the sign-in", async () => {
  const late = renewedAna();
  const requests = fakeApi(
    session("ana"),
    late.answer,
    session("bruno"),
    noContent,
  );
  fakeRead("/api/v1/me", sessionExpired, json(200, me("Bruno Lima")));
  const signInSent = () =>
    requests.some((request) => request.url === "/api/v1/auth/sign-in");
  const user = userEvent.setup();
  render(<App />);
  await vi.waitFor(() => expect(requests).toHaveLength(4));
  signInElsewhere("carla");

  await submitSignIn(user, "bruno.lima");
  expect(signInSent()).toBe(false);
  await arrive(late.release);

  expect(await screen.findByText("Bruno Lima")).toBeDefined();
  expect(signInSent()).toBe(true);
  await user.click(signOutButton());
  expect(requests.at(-1)!.headers.get("Authorization")).toBe(
    "Bearer token-bruno",
  );
});
