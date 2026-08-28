import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './http-types';
import { createApp } from './app';
import { config } from './config';
import { createContainer } from './container';
import { assertDatabaseReachable, databaseLocation, disconnectDatabase } from './database';
import { logger } from './logger';

const here = path.dirname(fileURLToPath(import.meta.url));
/** In production the bundle sits in dist/server, with the SPA beside it in dist/web. */
const webRoot = path.resolve(here, '../web');

/** Expired sessions are dead rows; clearing them hourly keeps the table small. */
const SESSION_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

async function main(): Promise<void> {
  try {
    await assertDatabaseReachable();
    logger.info({ database: databaseLocation() }, 'Database ready');
  } catch (err) {
    logger.fatal(
      { err, database: databaseLocation() },
      'Cannot open the database — check DATABASE_URL in .env and that the file is writable',
    );
    process.exit(1);
  }

  const container = createContainer();
  const app = createApp(container, { webRoot });

  const server = app.listen(config.PORT, config.HOST, () => {
    logger.info(
      { port: config.PORT, host: config.HOST, env: config.NODE_ENV },
      `Eventario listening on http://${config.HOST}:${config.PORT}`,
    );
  });

  const cleanup = setInterval(() => {
    container.auth
      .purgeExpiredSessions()
      .then((count) => {
        if (count > 0) logger.debug({ count }, 'Purged expired sessions');
      })
      .catch((err: unknown) => logger.warn({ err }, 'Session cleanup failed'));
  }, SESSION_CLEANUP_INTERVAL_MS);
  cleanup.unref();

  /**
   * Graceful shutdown. The Windows Service wrapper sends SIGTERM on stop and on
   * restart-after-upgrade; finishing in-flight requests avoids tearing down a
   * transaction mid-booking.
   */
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down');

    clearInterval(cleanup);
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });

    // Don't hang forever on a stuck connection.
    setTimeout(() => {
      logger.warn('Forcing shutdown after timeout');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'Fatal startup error');
  process.exit(1);
});
