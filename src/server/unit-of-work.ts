import { Prisma } from '@prisma/client';
import type { RepositoryContext, UnitOfWork } from '@shared/domain/unit-of-work';
import { PrismaEventRepository } from '@modules/events/infrastructure/prisma-event.repository';
import { PrismaRoomRepository } from '@modules/rooms/infrastructure/prisma-room.repository';
import { prisma, type PrismaTransactionClient } from './database';
import { logger } from './logger';

function buildContext(db: PrismaTransactionClient): RepositoryContext {
  return {
    events: new PrismaEventRepository(db),
    rooms: new PrismaRoomRepository(db),
  };
}

/** Prisma's write-conflict code, plus SQLite's own busy/locked signals. */
const WRITE_CONFLICT = 'P2034';
const MAX_ATTEMPTS = 3;

function isTransientConflict(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === WRITE_CONFLICT) {
    return true;
  }
  // better-sqlite3 surfaces contention as SQLITE_BUSY / SQLITE_LOCKED. Both mean
  // "try again", not "this is wrong".
  const message = err instanceof Error ? err.message : String(err);
  return /SQLITE_BUSY|SQLITE_LOCKED|database is locked/i.test(message);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Prisma-backed unit of work.
 *
 * ## Why booking is safe without explicit row locks
 *
 * Booking is read-then-write: check for conflicts, then insert. Two staff members
 * saving the same slot simultaneously must not both read "free" and both insert.
 *
 * On SQLite that is guaranteed by the engine rather than by us. There is exactly one
 * writer at a time, and a transaction sees a stable snapshot for its whole duration:
 * a second transaction cannot commit a conflicting booking between our read and our
 * write. If it tries, SQLite returns SQLITE_BUSY and the retry below re-runs the
 * whole use case — including the conflict check — against the newly committed state.
 *
 * ## What would have to change on a client/server database
 *
 * PostgreSQL, MySQL and SQL Server all allow genuinely concurrent writers, so the
 * check would need an explicit `SELECT ... FOR UPDATE` over the room-and-date range
 * to hold the gap until commit. An earlier MariaDB version of this code did exactly
 * that. Do **not** substitute a blanket SERIALIZABLE isolation level: on InnoDB that
 * promotes every plain SELECT to a locking read and deadlocks unrelated bookings —
 * measured at eight failures in ten non-overlapping inserts.
 *
 * src/server/concurrency.integration.test.ts proves the current behaviour against a
 * real database rather than asserting it.
 */
export class PrismaUnitOfWork implements UnitOfWork {
  readonly repositories: RepositoryContext = buildContext(prisma);

  async transaction<T>(fn: (ctx: RepositoryContext) => Promise<T>): Promise<T> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => fn(buildContext(tx)));
      } catch (err) {
        if (!isTransientConflict(err)) throw err;

        lastError = err;
        if (attempt < MAX_ATTEMPTS) {
          // Jittered backoff so two retrying transactions do not collide in lockstep.
          const backoff = attempt * 25 + Math.random() * 25;
          logger.warn({ attempt }, 'Write conflict; retrying transaction');
          await sleep(backoff);
        }
      }
    }

    logger.error({ err: lastError }, 'Transaction failed after retries');
    throw lastError;
  }
}

export const unitOfWork: UnitOfWork = new PrismaUnitOfWork();
