import { post } from "../common/http";
import { postWithSession, type Session } from "../common/session";

export function signIn(login: string, password: string): Promise<Session> {
  return post<Session>("/api/v1/auth/sign-in", { body: { login, password } });
}

export function signOut(): Promise<void> {
  return postWithSession<void>("/api/v1/auth/sign-out");
}
