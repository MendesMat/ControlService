import { vi } from "vitest";

export type SentRequest = {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
};

type Answer = () => Promise<Response>;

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

/** Replaces `fetch`: records each request and gives the next answer, in order. */
export function fakeApi(...answers: Answer[]): SentRequest[] {
  const requests: SentRequest[] = [];

  vi.stubGlobal("fetch", (url: string, init: RequestInit = {}) => {
    requests.push({
      url,
      method: init.method ?? "GET",
      headers: new Headers(init.headers),
      body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
    });
    const answer = answers.shift();
    return answer
      ? answer()
      : Promise.reject(new Error(`Unexpected request to ${url}`));
  });

  return requests;
}
