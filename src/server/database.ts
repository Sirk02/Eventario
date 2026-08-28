import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { Prisma, PrismaClient } from '@prisma/client';
import { config } from './config';

/**
 * Resolves `file:./relative/path.db` against the project root rather than the
 * process's working directory.
 *
 * PM2 sets `cwd`, but a manual `node dist/server/main.js` from elsewhere would
 * otherwise create a second, empty database beside wherever it was launched — the
 * kind of silent divergence that is very hard to notice and very easy to cause.
 */
function resolveDatabaseFile(url: string): string {
  const raw = url.replace(/^file:/, '');
  if (raw === ':memory:' || path.isAbsolute(raw)) return raw;

  const here = path.dirname(fileURLToPath(import.meta.url));
  // dist/server/main.js -> project root; src/server/database.ts -> project root.
  const projectRoot = path.resolve(here, '..', '..');
  return path.resolve(projectRoot, raw);
}

const databaseFile = resolveDatabaseFile(config.DATABASE_URL);

const adapter = new PrismaBetterSqlite3({
  url: databaseFile,
  /**
   * Write-Ahead Logging. Readers never block the writer and the writer never blocks
   * readers, so the kitchen report can be printed while someone is saving a booking.
   * It also survives an unclean shutdown far better than the rollback journal.
   */
  // eslint-disable-next-line @typescript-eslint/naming-convention
  timeout: 5_000,
});

export const prisma = new PrismaClient({ adapter });

/** Applied once at boot; PRAGMAs are per-connection, not stored in the file. */
async function applyPragmas(): Promise<void> {
  await prisma.$executeRawUnsafe('PRAGMA journal_mode = WAL');
  // Enforce the foreign keys the schema declares. SQLite ignores them by default.
  await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON');
  // Wait rather than fail immediately if another write is in flight.
  await prisma.$executeRawUnsafe('PRAGMA busy_timeout = 5000');

  /**
   * FULL, not NORMAL.
   *
   * Under WAL, `synchronous = NORMAL` is safe against an operating-system crash but
   * can lose recently committed transactions on a sudden power loss, because commits
   * are not individually flushed to disk. That is the usual, sensible trade.
   *
   * It is the wrong trade here. This runs on a machine at the restaurant that gets
   * switched off at closing time, sometimes at the wall or by holding the power
   * button. Losing the last few bookings taken before close is exactly the failure
   * this setting exists to prevent, and the cost is one fsync per commit against a
   * workload of a few writes an hour.
   */
  await prisma.$executeRawUnsafe('PRAGMA synchronous = FULL');
}

/** Proves the database is reachable and correctly configured. Called at boot. */
export async function assertDatabaseReachable(): Promise<void> {
  await applyPragmas();
  await prisma.$queryRaw`SELECT 1`;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

export function databaseLocation(): string {
  return databaseFile;
}

/**
 * The Prisma surface a repository is allowed to touch — Prisma's own transaction
 * client type, so the base client and a transaction handle are interchangeable.
 *
 * Accepting this instead of `PrismaClient` lets every repository method run inside a
 * caller's transaction without knowing whether it is in one, which is what keeps
 * transaction handling out of the domain layer.
 */
export type PrismaTransactionClient = Prisma.TransactionClient;
