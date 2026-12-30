type ApiErrorDetails = {
  /** The first message of each field the API refused. */
  fields?: Record<string, string | undefined>;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetails;

  constructor(
    status: number,
    code: string,
    message: string,
    details: ApiErrorDetails = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** The API refused one or more fields; `details.fields` says which and why. */
export function isRefusedFields(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === "validation_failed";
}

/** The record asked for does not exist, or does not exist anymore (API-16). */
export function isNotFound(error: unknown) {
  return error instanceof ApiError && error.status === 404;
}

/** The record changed since it was read (CNV-13). */
export function isConflict(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === "concurrency_conflict";
}
