import { ApiError } from "./ApiError";
import { post } from "./http";

export type Session = {
  /** The person of the session: the cookie is one per browser, so a renewal can bring another. */
  userId: string;
  accessToken: string;
  expiresIn: number;
  mustChangePassword: boolean;
};

// Only in memory: the token never reaches a storage that a script could read later.
let current: Session | null = null;

export function startSession(session: Session) {
  current = session;
}

let sessionOver: (message: string) => void = () => {};

/** `listener` receives the message to show when the session of the person ends. */
export function onSessionOver(listener: (message: string) => void) {
  sessionOver = listener;
}

export function forgetSession() {
  current = null;
}

// The cookie is one per browser, so only one person stays signed in: who signed in last.
const otherTabs = new BroadcastChannel("control-service:session");

/** Starts the session of who has just signed in and tells the other tabs whose it is. */
export function startSignedInSession(session: Session) {
  startSession(session);
  // Only the person goes: never the token, the login or the name.
  otherTabs.postMessage({ userId: session.userId });
}

otherTabs.onmessage = ({ data }: MessageEvent<Pick<Session, "userId">>) => {
  if (!current || current.userId === data.userId) return;

  forgetSession();
  sessionOver(
    "Outra pessoa entrou no sistema neste navegador. Entre de novo para continuar.",
  );
};

/**
 * One renewal at a time, in this page and in the other tabs of the browser: each one rotates the
 * cookie, so two at once would have the second refused.
 */
export function renewSession(): Promise<Session> {
  const stale = current;

  return navigator.locks.request("control-service:refresh", async () => {
    // Whoever waited uses the session that arrived in the meantime.
    if (current && current !== stale) return current;

    current = await post<Session>("/api/v1/auth/refresh");
    return current;
  });
}

/**
 * Sends a request of someone signed in. When the token has expired, renews it and repeats the
 * request once. Never renews by timer or by the clock: only the API says that a token stopped
 * being valid. When the renewal brings another person, the request is not repeated, so it never
 * acts on their account.
 */
export async function postRenewingToken<T>(
  path: string,
  body?: unknown,
): Promise<T> {
  const send = (session: Session) =>
    post<T>(path, { body, accessToken: session.accessToken });

  const asked = current!;
  try {
    return await send(asked);
  } catch (error) {
    if (!isSessionExpired(error)) throw error;

    const renewed = await renewSession();
    if (renewed.userId !== asked.userId) throw error;
    return send(renewed);
  }
}

/** Like `postRenewingToken`, and also tells the system when the session is over. */
export async function postWithSession<T>(
  path: string,
  body?: unknown,
): Promise<T> {
  try {
    return await postRenewingToken<T>(path, body);
  } catch (error) {
    if (isSessionOver(error)) sessionOver(error.message);
    throw error;
  }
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
