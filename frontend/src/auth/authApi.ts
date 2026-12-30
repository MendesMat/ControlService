import { post } from "../common/http";
import {
  postRenewingToken,
  postWithSession,
  type Session,
  writingCookie,
} from "../common/session";

export function signIn(login: string, password: string): Promise<Session> {
  // AUTH-17: after the renewal in progress, so the cookie of who signs in is written last.
  return writingCookie(() =>
    post<Session>("/api/v1/auth/sign-in", { body: { login, password } }),
  );
}

export function changePassword(
  password: string,
  passwordConfirmation: string,
): Promise<Session> {
  return postWithSession<Session>("/api/v1/auth/change-password", {
    password,
    passwordConfirmation,
  });
}

/** Leaving is what the person asked for, so a session already over is not news to the system. */
export function signOut(): Promise<void> {
  return postRenewingToken<void>("/api/v1/auth/sign-out");
}
