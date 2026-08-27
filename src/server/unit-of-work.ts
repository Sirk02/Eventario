import type { RepositoryContext, UnitOfWork } from '@shared/domain/unit-of-work';
import { PrismaEventRepository } from '@modules/events/infrastructure/prisma-event.repository';
import { PrismaRoomRepository } from '@modules/rooms/infrastructure/prisma-room.repository';
import { prisma, type PrismaTransactionClient } from './database';

function buildContext(db: PrismaTransactionClient): RepositoryContext {
  return {
    events: new PrismaEventRepository(db),
    rooms: new PrismaRoomRepository(db),
  };
}

/**
 * Prisma-backed unit of work.
 *
 * The `serializable` option exists for exactly one caller — the booking use case.
 * SQL Server's default READ COMMITTED lets two concurrent bookings both read "this
 * slot is free" before either inserts, producing precisely the double-booking the
 * application exists to prevent. SERIALIZABLE makes the second transaction block on
 * the first's range lock and then re-read the now-conflicting row.
 *
 * The lock is narrow because `findOccupyingRoomOnDate` filters on `(roomId, date)`,
 * which is covered by IX_Event_roomId_date. Bookings in other rooms or on other days
 * never contend, so the isolation upgrade costs nothing in practice.
 */
export class PrismaUnitOfWork implements UnitOfWork {
  readonly repositories: RepositoryContext = buildContext(prisma);

  async transaction<T>(
    fn: (ctx: RepositoryContext) => Promise<T>,
    options?: { readonly serializable?: boolean },
  ): Promise<T> {
    return prisma.$transaction(
      async (tx) => fn(buildContext(tx)),
      options?.serializable ? { isolationLevel: 'Serializable' } : undefined,
    );
  }
}

export const unitOfWork: UnitOfWork = new PrismaUnitOfWork();
