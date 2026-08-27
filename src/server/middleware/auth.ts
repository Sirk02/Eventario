import type { RequestHandler } from 'express';
import type { AuthService } from '@modules/auth/application/auth.service';
import type { UserRole } from '@shared/contracts/auth.contract';
import { AppError } from '@shared/domain/errors';

export const SESSION_COOKIE = 'eventario_session';

/**
 * Resolves the session cookie to a user, if one is present and valid.
 *
 * Deliberately does not reject anonymous requests — that is {@link requireAuth}'s
 * job. Separating them keeps "who is this?" distinct from "are they allowed?", so a
 * route that is genuinely public cannot accidentally inherit an auth requirement.
 */
export function attachUser(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (!token) return next();

    const user = await auth.authenticate(token);
    if (user) {
      req.user = user;
      req.sessionToken = token;
    }
    next();
  };
}

/** Rejects anonymous requests. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.user) throw AppError.unauthenticated();
  next();
};

/**
 * Rejects callers lacking one of the given roles.
 *
 * Always mounted after {@link requireAuth} so an anonymous caller gets 401 (log in)
 * rather than 403 (you may not), which is the difference between a fixable state and
 * a dead end for the person at the host stand.
 */
export function requireRole(...roles: readonly UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw AppError.unauthenticated();
    if (!roles.includes(req.user.role)) {
      throw AppError.forbidden('Esta acción requiere permisos de administrador.');
    }
    next();
  };
}
