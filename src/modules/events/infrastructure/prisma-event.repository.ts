import type { EventStatus } from '@shared/contracts/event.contract';
import type { PrismaTransactionClient } from '@server/database';
import { toClockTime, toIsoDate, type IsoDate } from '@shared/time/time';
import type { SchedulableEvent } from '../domain/event.entity';
import type {
  EventListFilter,
  EventRecord,
  EventRepository,
  EventWriteModel,
} from '../application/event.repository';

/** Shape returned by every query below; keeps the row-to-domain mapping in one place. */
const RECORD_SELECT = {
  id: true,
  title: true,
  roomId: true,
  date: true,
  startTime: true,
  endTime: true,
  pax: true,
  status: true,
  specialNotes: true,
  cancelReason: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { displayName: true } },
  updatedBy: { select: { displayName: true } },
} as const;

type EventRow = {
  id: string;
  title: string;
  roomId: string;
  date: string;
  startTime: string;
  endTime: string;
  pax: number;
  status: string;
  specialNotes: string;
  cancelReason: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { displayName: string } | null;
  updatedBy: { displayName: string } | null;
};

/**
 * Maps a database row to a domain record.
 *
 * `status` is a plain string in SQL Server (no native enums), so the cast here is the
 * boundary where an unconstrained column becomes a typed value. The CHECK constraint
 * added in the initial migration is what makes the cast safe.
 */
function toRecord(row: EventRow): EventRecord {
  return {
    id: row.id,
    title: row.title,
    roomId: row.roomId,
    date: toIsoDate(row.date),
    startTime: toClockTime(row.startTime),
    endTime: toClockTime(row.endTime),
    pax: row.pax,
    status: row.status as EventStatus,
    specialNotes: row.specialNotes,
    cancelReason: row.cancelReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    createdByName: row.createdBy?.displayName ?? null,
    updatedByName: row.updatedBy?.displayName ?? null,
  };
}

export class PrismaEventRepository implements EventRepository {
  constructor(private readonly db: PrismaTransactionClient) {}

  async findById(id: string): Promise<EventRecord | null> {
    const row = await this.db.event.findUnique({ where: { id }, select: RECORD_SELECT });
    return row ? toRecord(row) : null;
  }

  async list(filter: EventListFilter): Promise<EventRecord[]> {
    const rows = await this.db.event.findMany({
      where: {
        ...(filter.roomId ? { roomId: filter.roomId } : {}),
        ...(filter.from || filter.to
          ? {
              date: {
                ...(filter.from ? { gte: filter.from } : {}),
                ...(filter.to ? { lte: filter.to } : {}),
              },
            }
          : {}),
      },
      select: RECORD_SELECT,
      // `date` and `startTime` are fixed-width strings, so lexicographic ordering in
      // SQL Server is chronological ordering — no per-row conversion needed.
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
    return rows.map(toRecord);
  }

  async findOccupyingRoomOnDate(roomId: string, date: IsoDate): Promise<SchedulableEvent[]> {
    const rows = await this.db.event.findMany({
      // Filtering cancelled bookings out in SQL rather than in JS keeps the row count
      // (and the SERIALIZABLE range lock) as small as the rule allows.
      where: { roomId, date, status: { not: 'Cancelado' } },
      select: { id: true, roomId: true, date: true, startTime: true, endTime: true, status: true },
    });

    return rows.map((row) => ({
      id: row.id,
      roomId: row.roomId,
      date: toIsoDate(row.date),
      startTime: toClockTime(row.startTime),
      endTime: toClockTime(row.endTime),
      status: row.status as EventStatus,
    }));
  }

  async create(data: EventWriteModel, actorId: string): Promise<EventRecord> {
    const row = await this.db.event.create({
      data: { ...data, createdById: actorId, updatedById: actorId },
      select: RECORD_SELECT,
    });
    return toRecord(row);
  }

  async update(id: string, data: EventWriteModel, actorId: string): Promise<EventRecord> {
    const row = await this.db.event.update({
      where: { id },
      data: { ...data, updatedById: actorId },
      select: RECORD_SELECT,
    });
    return toRecord(row);
  }

  async delete(id: string): Promise<void> {
    await this.db.event.delete({ where: { id } });
  }
}
