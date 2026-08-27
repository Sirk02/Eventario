import type { IsoDate } from '@shared/time/time';
import type { RestaurantEvent, SchedulableEvent } from '../domain/event.entity';

/** An event plus its audit metadata, as read from storage. */
export interface EventRecord extends RestaurantEvent {
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly createdByName: string | null;
  readonly updatedByName: string | null;
}

export interface EventListFilter {
  readonly from?: IsoDate;
  readonly to?: IsoDate;
  readonly roomId?: string;
}

/** Fields the caller supplies; identity and audit columns are set by the repository. */
export type EventWriteModel = Omit<RestaurantEvent, 'id'>;

/**
 * Storage port for events. Depending on this interface rather than on Prisma keeps
 * the application services testable without a database and keeps SQL Server details
 * from leaking upward.
 */
export interface EventRepository {
  findById(id: string): Promise<EventRecord | null>;

  list(filter: EventListFilter): Promise<EventRecord[]>;

  /**
   * Every booking in one room on one date that could block a new one.
   *
   * Narrow by design: the overbooking check must never pull the whole table, and
   * inside a SERIALIZABLE transaction the range lock this takes is what actually
   * prevents two concurrent bookings from both passing the check.
   */
  findOccupyingRoomOnDate(roomId: string, date: IsoDate): Promise<SchedulableEvent[]>;

  create(data: EventWriteModel, actorId: string): Promise<EventRecord>;

  update(id: string, data: EventWriteModel, actorId: string): Promise<EventRecord>;

  delete(id: string): Promise<void>;
}
