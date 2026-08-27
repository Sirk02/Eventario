import type { AuthenticatedUser } from '@modules/auth/application/auth.service';

/**
 * Adds the authenticated caller to Express's Request.
 *
 * Declared once here so route handlers read `req.user` with full typing instead of
 * casting, and so it is impossible to forget that the field may be absent.
 */
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      sessionToken?: string;
    }
  }
}

export {};
