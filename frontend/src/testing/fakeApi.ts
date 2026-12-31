import { vi } from "vitest";
import { catalog, me } from "./menu";

export type SentRequest = {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
};

export type Answer = () => Promise<Response>;

/** The answers to each address that is read, in order; the last one repeats. */
const reads = new Map<string, Answer[]>();

export function json(status: number, body: unknown): Answer {
  return () => Promise.resolve(Response.json(body, { status }));
}

export function html(status: number): Answer {
  const headers = { "Content-Type": "text/html" };
  return () =>
    Promise.resolve(new Response("<h1>Bad Gateway</h1>", { status, headers }));
}

export const noContent: Answer = () =>
  Promise.resolve(new Response(null, { status: 204 }));

export const noAnswerYet: Answer = () => new Promise<Response>(() => {});

export const networkFailure: Answer = () =>
  Promise.reject(new TypeError("Failed to fetch"));

export function fakeRead(url: string, ...answers: Answer[]) {
  reads.set(url, answers);
}

/** These read too, though the API asks for them with POST (API-04). */
const readsByPost = ["/api/v1/users/search", "/api/v1/users/login-suggestion"];

function nextRead(url: string) {
  const answers = reads.get(url) ?? [];
  return answers.length > 1 ? answers.shift() : answers[0];
}

/**
 * Replaces `fetch`: records each request. A GET, a search or a suggestion is answered by its
 * address, as set with `fakeRead`; any other request takes the next answer, in order. The menu of Ana is read
 * unless the test says otherwise.
 */
export function fakeApi(...answers: Answer[]): SentRequest[] {
  const requests: SentRequest[] = [];
  fakeRead("/api/v1/me", json(200, me()));
  fakeRead("/api/v1/screens", json(200, catalog));

  vi.stubGlobal("fetch", (url: string, init: RequestInit = {}) => {
    requests.push({
      url,
      method: init.method ?? "GET",
      headers: new Headers(init.headers),
      body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
    });
    const isRead =
      (init.method ?? "GET") === "GET" || readsByPost.includes(url);
    const answer = isRead ? nextRead(url) : answers.shift();
    return answer
      ? answer()
      : Promise.reject(new Error(`Unexpected request to ${url}`));
  });

  return requests;
}
