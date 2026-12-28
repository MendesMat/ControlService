import { post } from "../common/http";

type Session = { accessToken: string; expiresIn: number; mustChangePassword: boolean };

export function signIn(login: string, password: string): Promise<Session> {
  return post<Session>("/api/v1/auth/sign-in", { body: { login, password } });
}
