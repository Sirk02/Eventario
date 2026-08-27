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

/**
 * Prisma error code for "write conflict or deadlock". InnoDB resolves a deadlock by
 * killing one transaction; the victim is arbitrary and the condition is transient.
 */
const WRITE_CONFLICT = 'P2034';
const MAX_ATTEMPTS = 3;

function isTransientConflict(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === WRITE_CONFLICT;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Prisma-backed unit of work.
 *
 * Runs at InnoDB's default REPEATABLE READ rather than SERIALIZABLE. That is a
 * deliberate correction: on InnoDB, SERIALIZABLE silently promotes every plain SELECT
 * to a locking read taking shared next-key locks, so two transactions inserting into
 * the same index gap deadlock each other. Measured against MariaDB 10.4, that failed
 * eight of ten *non-overlapping* bookings — a rule meant to prevent double-booking was
 * instead breaking unrelated ones.
 *
 * Correctness now comes from an explicit `SELECT ... FOR UPDATE` over the one
 * room-and-date range being booked, which locks exactly the rows and gap that matter.
 *
 * The retry is a safety net, not the mechanism: InnoDB can still pick a deadlock
 * victim under unusual interleavings, and that condition is transient by definition.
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
          // Brief jittered backoff so two retrying transactions do not collide again
          // in lockstep.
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
