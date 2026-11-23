/**
 * Errores de aplicación tipados para un manejo centralizado.
 * Los mensajes son seguros para mostrar al usuario (no exponen detalles internos).
 */
export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "VALIDATION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INTERNAL";

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: AppErrorCode,
    message: string,
    status: number,
    details?: unknown
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "You need to sign in to continue.") {
    super("UNAUTHENTICATED", message, 401);
    this.name = "AuthenticationError";
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "You do not have permission to do this.") {
    super("FORBIDDEN", message, 403);
    this.name = "AuthorizationError";
  }
}

export class ValidationError extends AppError {
  constructor(message = "The data entered is not valid.", details?: unknown) {
    super("VALIDATION", message, 422, details);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "The requested resource was not found.") {
    super("NOT_FOUND", message, 404);
    this.name = "NotFoundError";
  }
}

/**
 * Normaliza cualquier error a un mensaje seguro para el cliente.
 * Los errores no controlados se registran y se devuelven de forma genérica.
 */
export function toClientError(error: unknown): {
  code: AppErrorCode;
  message: string;
} {
  if (error instanceof AppError) {
    return { code: error.code, message: error.message };
  }
  console.error("[unhandled-error]", error);
  return {
    code: "INTERNAL",
    message: "An unexpected error occurred. Try again.",
  };
}
