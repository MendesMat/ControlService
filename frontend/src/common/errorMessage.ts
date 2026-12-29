import { ApiError } from "./ApiError";

export const noAnswerMessage =
  "Não foi possível concluir agora. Verifique a internet e tente de novo.";

/** The text of an unexpected error is technical, so the person never sees it. */
export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : noAnswerMessage;
}
