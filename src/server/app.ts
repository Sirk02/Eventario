import path from 'node:path';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { authRoutes } from '@modules/auth/api/auth.routes';
import { eventRoutes } from '@modules/events/api/event.routes';
import { roomRoutes } from '@modules/rooms/api/room.routes';
import type { Container } from './container';
import { logger } from './logger';
import { attachUser } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error-handler';

export interface CreateAppOptions {
  /** Absolute path to the built SPA. Omitted in tests, which exercise the API only. */
  readonly webRoot?: string;
}

/**
 * Builds the Express application.
 *
 * The API and the SPA are served from one origin, so there is no CORS layer and no
 * cross-site cookie handling — the two most common ways a small deployment ends up
 * accidentally permissive.
 */
export function createApp(container: Container, options: CreateAppOptions = {}): Express {
  const app = express();

  // Behind no proxy on the LAN; keeping this off means express-rate-limit trusts the
  // socket address rather than a spoofable X-Forwarded-For header.
  app.set('trust proxy', false);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // Vite emits a hashed stylesheet, but inline styles are still used by the
          // print layout and by React's style prop.
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          // Helmet enables this by default. It instructs the browser to rewrite
          // every http:// request to https://, which on a plain-HTTP LAN deployment
          // reached by IP makes the app unreachable. Re-enable it together with
          // COOKIE_SECURE and hsts if TLS is ever put in front.
          upgradeInsecureRequests: null,
        },
      },
      // Plain HTTP on the LAN: telling browsers to force HTTPS would make the app
      // unreachable by IP. Revisit together with COOKIE_SECURE if TLS is added.
      hsts: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.use(pinoHttp({ logger }));
  // Bodies are small; a tight cap makes memory-exhaustion attempts pointless.
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Identify the caller once, before any route needs to know who they are.
  app.use('/api', attachUser(container.auth));

  app.use('/api/auth', authRoutes(container.auth));
  app.use('/api/events', eventRoutes(container.events));
  app.use('/api/rooms', roomRoutes(container.rooms));

  // Unmatched /api paths are errors, not the SPA -- otherwise a typo'd endpoint
  // returns index.html and the client fails while parsing HTML as JSON.
  app.use('/api', notFoundHandler);

  if (options.webRoot) {
    app.use(express.static(options.webRoot, { index: false, maxAge: '1h' }));
    // Client-side routing: any non-API path renders the SPA shell.
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(options.webRoot!, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
