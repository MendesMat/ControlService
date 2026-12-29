import { post } from "./http";

export type Session = {
  accessToken: string;
  expiresIn: number;
  mustChangePassword: boolean;
};

export function renewSession(): Promise<Session> {
  return post<Session>("/api/v1/auth/refresh");
}
