import { ApiError } from "./ApiError";
import { post } from "./http";

export type Session = {
  accessToken: string;
  expiresIn: number;
  mustChangePassword: boolean;
};

// Only in memory: the token never reaches a storage that a script could read later.
let current: Session | null = null;

export function startSession(session: Session) {
  current = session;
}

export function forgetSession() {
  current = null;
}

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
 * A request of someone signed in. When the token has expired, renews it and repeats the request
 * once. Never renews by timer or by the clock: only the API says that a token stopped being valid.
 */
export async function postWithSession<T>(
  path: string,
  body?: unknown,
): Promise<T> {
  const send = (session: Session) =>
    post<T>(path, { body, accessToken: session.accessToken });

  try {
    return await send(current!);
  } catch (error) {
    if (!isExpiredToken(error)) throw error;
    return send(await renewSession());
  }
}

function isExpiredToken(error: unknown) {
  return error instanceof ApiError && error.code === "session_expired";
}
