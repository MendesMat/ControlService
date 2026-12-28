import { ApiError } from "./ApiError";

const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

type RequestOptions = { body?: unknown; accessToken?: string };

export async function post<T>(
  path: string,
  { body, accessToken }: RequestOptions = {},
): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: headersFor(accessToken),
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
  throw new ApiError(response.status, content.code, content.message);
}

function headersFor(accessToken?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);

  return headers;
}

function noAnswer(status: number) {
  return new ApiError(status, "no_answer", noAnswerMessage);
}

function isProblem(
  content: unknown,
): content is { code: string; message: string } {
  const problem = content as { code?: unknown; message?: unknown } | null;

  return (
    typeof problem?.code === "string" && typeof problem.message === "string"
  );
}
