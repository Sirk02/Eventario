import type { RequestHandler, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '@shared/domain/errors';

/**
 * Request validation at the edge.
 *
 * These parse rather than merely check: handlers downstream receive values already
 * trimmed, coerced and defaulted, so no handler re-derives what a field means. A
 * ZodError thrown here is caught by the terminal error handler and rendered as a 400
 * carrying per-field messages, which the forms display inline.
 */

export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    req.body = schema.parse(req.body);
    next();
  };
}

/**
 * Express 5 exposes `req.query` as a getter with no setter, so the parsed value is
 * stashed in `res.locals` — the framework's own per-request scratch space — and read
 * back with {@link validatedQuery}.
 */
export function validateQuery<T>(schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    res.locals['query'] = schema.parse(req.query);
    next();
  };
}

export function validatedQuery<T>(res: Response): T {
  return res.locals['query'] as T;
}

/**
 * Reads a required route parameter.
 *
 * Express types params as possibly absent (and possibly repeated), which is honest:
 * a mounted router can be reached by a path that never bound the placeholder. Rather
 * than assert with `!` at a dozen call sites, this converts that case into the same
 * structured 400 every other validation failure produces.
 */
export function requiredParam(
  req: { params: Record<string, string | string[] | undefined> },
  name: string,
): string {
  const value = req.params[name];
  if (typeof value !== 'string' || value.length === 0) {
    throw AppError.validation(`Parámetro de ruta inválido: ${name}.`);
  }
  return value;
}
