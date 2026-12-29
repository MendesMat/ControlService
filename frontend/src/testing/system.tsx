// What the tests of the system share: the session, the menu and the way in.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { fakeApi, fakeRead, json } from "./fakeApi";
import { me } from "./menu";

export const session = (userId = "ana", mustChangePassword = false) =>
  json(200, {
    userId,
    accessToken: `token-${userId}`,
    expiresIn: 900,
    mustChangePassword,
  });

/** Opens the system with a session already there and waits for the home screen. */
export async function openSystem() {
  render(<App />);
  await screen.findByRole("button", { name: "Sair" });
}

/** Opens the system for someone with the given levels on the screens. */
export async function openMenu(levels?: Record<string, string>) {
  fakeApi(session());
  fakeRead("/api/v1/me", json(200, me("Ana Souza", levels)));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("navigation", { name: "Menu principal" });
  return user;
}

export const title = () =>
  screen.getByRole("heading", { level: 1 }).textContent;

export const menuNav = () =>
  screen.getByRole("navigation", { name: "Menu principal" });

export const areaButton = (name: string) =>
  within(menuNav()).getByRole("button", { name });

export const screenButton = (name: string) =>
  within(menuNav()).getByRole("button", { name });
