import { ApiError } from "./ApiError";
import { del, get, post, put } from "./http";
import type { NoticeProps } from "./Notice";

export type Session = {
  /** The person of the session: the cookie is one per browser, so a renewal can bring another. */
  userId: string;
  accessToken: string;
  expiresIn: number;
  mustChangePassword: boolean;
};

// Only in memory: the token never reaches a storage that a script could read later.
let current: Session | null = null;

let sessionOver: (why: NoticeProps) => void = () => {};

/** `listener` receives what to tell when the session of the person ends. */
export function onSessionOver(listener: (why: NoticeProps) => void) {
  sessionOver = listener;
}

function lose(message: string) {
  sessionOver({ tone: "error", message });
}

/** Leaves the session because of what the person did, which is not a failure. */
export function endSession(message: string) {
  sessionOver({ tone: "info", message });
}

let forbidden: () => void = () => {};

/** `listener` is called when the API refuses something above the level of the person (PERM-14). */
export function onForbidden(listener: () => void) {
  forbidden = listener;
}

let sessionsLeft = 0;

export function forgetSession() {
  current = null;
  sessionsLeft += 1;
}

// The cookie is one per browser, so only one person stays signed in: who signed in last.
const otherTabs = new BroadcastChannel("control-service:session");

/** Every session that arrives goes through here, so the other tabs always hear whose it is. */
export function startSession(session: Session) {
  current = session;
  // Only the person goes: never the token, the login or the name.
  otherTabs.postMessage({ userId: session.userId });
}

otherTabs.onmessage = ({ data }: MessageEvent<Pick<Session, "userId">>) => {
  if (!current || current.userId === data.userId) return;

  forgetSession();
  lose(
    "Outra pessoa entrou no sistema neste navegador. Entre de novo para continuar.",
  );
};

/**
 * One request that writes the session cookie at a time, in this page and in the other tabs of the
 * browser. A renewal rotates the cookie, so two at once would have the second refused, and one
 * answered after a sign-in would put back the cookie of the previous person (AUTH-41).
 */
export function writingCookie<T>(request: () => Promise<T>): Promise<T> {
  return navigator.locks.request("control-service:refresh", request);
}

/** Renews the session, or takes the one that arrived while waiting for its turn. */
export function renewSession(stale = current): Promise<Session> {
  // Read before waiting for the lock: the page can leave while the renewal is still queued.
  const leftWhenAsked = sessionsLeft;

  return writingCookie(async () => {
    // Whoever waited uses the session that arrived in the meantime.
    if (current && current !== stale) return current;

    const renewed = await post<Session>("/api/v1/auth/refresh");
    // AUTH-41: after leaving, the session is not kept nor told to the other tabs.
    if (sessionsLeft === leftWhenAsked) startSession(renewed);
    return renewed;
  });
}

type Request<T> = (accessToken: string) => Promise<T>;

/**
 * AUTH-41: once the page leaves a session, nothing it asked for before counts anymore. The answer
 * to what was asked until now is then discarded: it never settles, and nothing acts on it.
 */
function discardingAfterLeaving() {
  const leftWhenAsked = sessionsLeft;
  const hasLeft = () => sessionsLeft !== leftWhenAsked;
  const never = () => new Promise<never>(() => {});

  return <T>(answer: Promise<T>): Promise<T> =>
    answer.then(
      (value) => (hasLeft() ? never() : value),
      (error) => {
        if (hasLeft()) return never();
        throw error;
      },
    );
}

/**
 * Sends a request of someone signed in. When the token has expired, renews it and repeats the
 * request once. Never renews by timer or by the clock: only the API says that a token stopped
 * being valid. When the renewal brings another person, the request is not repeated, so it never
 * acts on their account.
 */
async function renewingToken<T>(request: Request<T>): Promise<T> {
  const asked = current!;
  const unlessLeft = discardingAfterLeaving();

  try {
    return await unlessLeft(request(asked.accessToken));
  } catch (error) {
    if (!isSessionExpired(error)) throw error;

    const renewed = await unlessLeft(renewSession(asked));
    if (renewed.userId !== asked.userId) throw error;
    return unlessLeft(request(renewed.accessToken));
  }
}

/**
 * Like `renewingToken`, and also tells the system when the session is over or when something was
 * refused.
 */
async function withSession<T>(request: Request<T>): Promise<T> {
  try {
    return await renewingToken(request);
  } catch (error) {
    if (isSessionOver(error)) lose(error.message);
    if (isForbidden(error)) forbidden();
    throw error;
  }
}

export function postRenewingToken<T>(path: string, body?: unknown) {
  return renewingToken((accessToken) => post<T>(path, { body, accessToken }));
}

/** With `version`, only if the record is still the version that was read (CNV-12). */
export function postWithSession<T>(
  path: string,
  body?: unknown,
  version?: string,
) {
  return withSession((accessToken) =>
    post<T>(path, { body, accessToken, version }),
  );
}

export function getWithSession<T>(path: string) {
  return withSession((accessToken) => get<T>(path, { accessToken }));
}

export function putWithSession<T>(
  path: string,
  body: unknown,
  version: string,
) {
  return withSession((accessToken) =>
    put<T>(path, { body, accessToken, version }),
  );
}

export function deleteWithSession(path: string, version: string) {
  return withSession((accessToken) => del(path, { accessToken, version }));
}

function isForbidden(error: unknown) {
  return error instanceof ApiError && error.code === "forbidden";
}

function isSessionExpired(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === "session_expired";
}

/** A deactivated account is not renewed: the answer would be the same. */
function isSessionOver(error: unknown): error is ApiError {
  if (isSessionExpired(error)) return true;
  return (
    error instanceof ApiError &&
    error.status === 401 &&
    error.code === "account_inactive"
  );
}
