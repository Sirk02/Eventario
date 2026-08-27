import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, isAppError } from '@shared/domain/errors';
import { logger } from '../logger';

/** Uniform error body. Clients switch on `code`, never on the message text. */
interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  const body: ErrorBody = {
    error: { code: 'NOT_FOUND', message: 'Recurso no encontrado.' },
  };
  res.status(404).json(body);
};

/**
 * Terminal error handler.
 *
 * Known errors (AppError, ZodError) become structured responses. Anything else is a
 * bug: it is logged in full server-side and reported to the client as a bare 500,
 * because stack traces and driver messages leak schema details and file paths.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (isAppError(err)) {
    if (err.status >= 500) {
      // Ours. Log everything, stack included.
      logger.error({ err, code: err.code, path: req.path }, 'Request failed');
    } else {
      // Theirs, and entirely routine: a rejected double-booking or an expired
      // session is the app working. Logging a stack trace for each would bury the
      // real faults and grow the service log without telling anyone anything.
      logger.info(
        { code: err.code, status: err.status, path: req.path, method: req.method },
        err.message,
      );
    }

    const body: ErrorBody = {
      error: { code: err.code, message: err.message, ...(err.details && { details: err.details }) },
    };
    res.status(err.status).json(body);
    return;
  }

  if (err instanceof ZodError) {
    const validation = AppError.validation('Los datos enviados no son válidos.', {
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    res.status(validation.status).json({
      error: { code: validation.code, message: validation.message, details: validation.details },
    } satisfies ErrorBody);
    return;
  }

  logger.error({ err, path: req.path, method: req.method }, 'Unhandled error');
  res.status(500).json({
    error: { code: 'INTERNAL', message: 'Ocurrió un error inesperado.' },
  } satisfies ErrorBody);
};
