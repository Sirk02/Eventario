import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  changePasswordSchema,
  createUserSchema,
  loginSchema,
} from '@shared/contracts/auth.contract';
import { AppError } from '@shared/domain/errors';
import { config } from '@server/config';
import { SESSION_COOKIE, requireAuth, requireRole } from '@server/middleware/auth';
import { requiredParam, validateBody } from '@server/middleware/validate';
import type { AuthService } from '../application/auth.service';

/**
 * Throttles credential guessing. Keyed by IP, which on a restaurant LAN means a
 * single till or tablet — enough to slow an attacker without locking out the whole
 * floor, since a legitimate user needs only a handful of attempts.
 */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // Successful logins should not count toward the budget for a shared terminal.
  skipSuccessfulRequests: true,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.',
    },
  },
});

export function authRoutes(auth: AuthService): Router {
  const router = Router();

  router.post('/login', loginLimiter, validateBody(loginSchema), async (req, res) => {
    const { user, token, expiresAt } = await auth.login(req.body);

    res.cookie(SESSION_COOKIE, token, {
      // Unreadable from JavaScript, so an XSS bug cannot exfiltrate the session.
      httpOnly: true,
      // False for plain-HTTP LAN access, or the browser would never send the cookie.
      // Flip COOKIE_SECURE the day a TLS terminator goes in front of this.
      secure: config.COOKIE_SECURE,
      // The API and the SPA share an origin, so nothing legitimate is cross-site.
      sameSite: 'strict',
      expires: expiresAt,
      path: '/',
    });

    res.json({ user });
  });

  router.post('/logout', async (req, res) => {
    if (req.cookies?.[SESSION_COOKIE]) {
      await auth.logout(req.cookies[SESSION_COOKIE] as string);
    }
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.status(204).end();
  });

  /** The SPA calls this on load to decide between the app and the login screen. */
  router.get('/me', (req, res) => {
    if (!req.user) throw AppError.unauthenticated();
    res.json({ user: req.user });
  });

  router.post(
    '/change-password',
    requireAuth,
    validateBody(changePasswordSchema),
    async (req, res) => {
      await auth.changePassword(req.user!.id, req.body);
      // Every session was just revoked, including this one.
      res.clearCookie(SESSION_COOKIE, { path: '/' });
      res.status(204).end();
    },
  );

  // --- User administration -------------------------------------------------
  router.get('/users', requireAuth, requireRole('admin'), async (_req, res) => {
    res.json(await auth.listUsers());
  });

  router.post(
    '/users',
    requireAuth,
    requireRole('admin'),
    validateBody(createUserSchema),
    async (req, res) => {
      res.status(201).json(await auth.createUser(req.body));
    },
  );

  router.post(
    '/users/:id/deactivate',
    requireAuth,
    requireRole('admin'),
    async (req, res) => {
      // Removing your own access is never intentional and locks out the last admin.
      if (requiredParam(req, 'id') === req.user!.id) {
        throw AppError.validation('No puedes desactivar tu propia cuenta.');
      }
      await auth.setUserActive(requiredParam(req, 'id'), false);
      res.status(204).end();
    },
  );

  router.post('/users/:id/activate', requireAuth, requireRole('admin'), async (req, res) => {
    await auth.setUserActive(requiredParam(req, 'id'), true);
    res.status(204).end();
  });

  return router;
}
