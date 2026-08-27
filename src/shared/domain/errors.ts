/**
 * Domain and application error taxonomy.
 *
 * Every error carries a stable machine-readable `code` and an HTTP status. The API
 * error handler translates these directly, so no route needs its own try/catch and
 * no internal detail (stack, SQL, driver message) can leak to a client by accident.
 */

export type AppErrorCode =
  | 'VALIDATION_FAILED'
  | 'ROOM_UNAVAILABLE'
  | 'ROOM_CAPACITY_EXCEEDED'
  | 'CANCELLATION_REASON_REQUIRED'
  | 'NOT_FOUND'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'INTERNAL';

const STATUS_BY_CODE: Record<AppErrorCode, number> = {
  VALIDATION_FAILED: 400,
  ROOM_UNAVAILABLE: 409,
  ROOM_CAPACITY_EXCEEDED: 422,
  CANCELLATION_REASON_REQUIRED: 422,
  NOT_FOUND: 404,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/** Extra context safe to serialise to the client (never contains internals). */
export type ErrorDetails = Record<string, unknown>;

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly details?: ErrorDetails;

  constructor(code: AppErrorCode, message: string, details?: ErrorDetails) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    if (details) this.details = details;
  }

  static notFound(entity: string, id?: string): AppError {
    return new AppError('NOT_FOUND', `${entity} no encontrado.`, id ? { id } : undefined);
  }

  static validation(message: string, details?: ErrorDetails): AppError {
    return new AppError('VALIDATION_FAILED', message, details);
  }

  static forbidden(message = 'No tienes permisos para realizar esta acción.'): AppError {
    return new AppError('FORBIDDEN', message);
  }

  static unauthenticated(message = 'Debes iniciar sesión.'): AppError {
    return new AppError('UNAUTHENTICATED', message);
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
