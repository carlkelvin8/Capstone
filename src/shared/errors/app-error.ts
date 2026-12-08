export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "CONFIGURATION_ERROR"
  | "DATABASE_ERROR"
  | "INTERNAL_ERROR";

const STATUS_MAP: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  CONFIGURATION_ERROR: 503,
  DATABASE_ERROR: 500,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = STATUS_MAP[code];
    this.details = details;
  }
}

export interface ActionResult<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export function okResult<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

function sanitizeDetails(
  details?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!details) return undefined;
  const safeEntries = Object.entries(details).filter(([key]) => key !== "cause");
  if (safeEntries.length === 0) return undefined;
  return Object.fromEntries(safeEntries);
}

export function errResult<T = never>(error: unknown): ActionResult<T> {
  if (error instanceof AppError) {
    if (error.details?.cause && process.env.NODE_ENV !== "test") {
      console.error(`[AppError:${error.code}] ${error.message}`, error.details.cause);
    }
    return {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        details: sanitizeDetails(error.details),
      },
    };
  }

  if (error instanceof Error) {
    if (process.env.NODE_ENV !== "test") {
      console.error("[InternalError]", error);
    }
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred.",
      },
    };
  }

  return {
    ok: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
    },
  };
}
