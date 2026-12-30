import { ApiError } from "./ApiError";
import { noAnswerMessage } from "./errorMessage";

type RequestOptions = {
  body?: unknown;
  accessToken?: string;
  /** The version of the record that was read, for the API to refuse an old one (CNV-12). */
  version?: string;
};

export function get<T>(path: string, options: RequestOptions = {}) {
  return send<T>("GET", path, options);
}

export function post<T>(path: string, options: RequestOptions = {}) {
  return send<T>("POST", path, options);
}

export function put<T>(path: string, options: RequestOptions = {}) {
  return send<T>("PUT", path, options);
}

export function del(path: string, options: RequestOptions = {}) {
  return send<void>("DELETE", path, options);
}

async function send<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  { body, accessToken, version }: RequestOptions,
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: headersFor(accessToken, version),
    body: JSON.stringify(body),
  }).catch(() => {
    throw noAnswer(0);
  });
  if (response.status === 204) return undefined as T;

  const content = await response.json().catch(() => {
    throw noAnswer(response.status);
  });

  if (response.ok) return content as T;
  if (!isProblem(content)) throw noAnswer(response.status);
  throw new ApiError(response.status, content.code, content.message, {
    fields: firstMessages(content.errors),
  });
}

function firstMessages(errors: Record<string, string[]> = {}) {
  return Object.fromEntries(
    Object.entries(errors).map(([field, [first]]) => [field, first]),
  );
}

function headersFor(accessToken?: string, version?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (version) headers.set("If-Match", `"${version}"`);

  return headers;
}

function noAnswer(status: number) {
  return new ApiError(status, "no_answer", noAnswerMessage);
}

type Problem = {
  code: string;
  message: string;
  errors?: Record<string, string[]>;
};

function isProblem(content: unknown): content is Problem {
  const problem = content as { code?: unknown; message?: unknown } | null;

  return (
    typeof problem?.code === "string" && typeof problem.message === "string"
  );
}
