export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toErrorResponse(error: unknown): {
  status: number;
  body: { error: string; code: string };
} {
  if (isAppError(error)) {
    return {
      status: error.status,
      body: { error: error.message, code: error.code },
    };
  }
  console.error("[DraftSpace API Error]", error);
  return {
    status: 500,
    body: {
      error: "An unexpected server error occurred.",
      code: "INTERNAL_ERROR",
    },
  };
}
