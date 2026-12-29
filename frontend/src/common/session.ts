import { post } from "./http";

export type Session = {
  accessToken: string;
  expiresIn: number;
  mustChangePassword: boolean;
};

// Only in memory: the token never reaches a storage that a script could read later.
let current: Session | null = null;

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
