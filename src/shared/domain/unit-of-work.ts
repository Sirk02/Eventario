import type { EventRepository } from '@modules/events/application/event.repository';
import type { RoomRepository } from '@modules/rooms/application/room.repository';

/** The repositories a use case can reach, all bound to the same transaction. */
export interface RepositoryContext {
  readonly events: EventRepository;
  readonly rooms: RoomRepository;
}

/**
 * Runs work atomically.
 *
 * Booking a room is read-then-write: check for conflicts, then insert. Without a
 * transaction two staff members booking the same slot at the same moment can both
 * read "free" and both insert — the exact double-booking the app exists to prevent.
 * `serializable` makes SQL Server take range locks so the second caller blocks and
 * then correctly sees the first booking.
 */
export interface UnitOfWork {
  transaction<T>(
    fn: (ctx: RepositoryContext) => Promise<T>,
    options?: { readonly serializable?: boolean },
  ): Promise<T>;

  /** Repositories outside any transaction, for pure reads. */
  readonly repositories: RepositoryContext;
}
