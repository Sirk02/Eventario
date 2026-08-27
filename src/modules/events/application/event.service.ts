import type {
  CreateEventInput,
  EventDto,
  UpdateEventInput,
} from '@shared/contracts/event.contract';
import { AppError } from '@shared/domain/errors';
import type { RepositoryContext, UnitOfWork } from '@shared/domain/unit-of-work';
import { toClockTime, toIsoDate } from '@shared/time/time';
import type { SchedulableEvent } from '../domain/event.entity';
import { findScheduleConflict } from '../domain/scheduling';
import {
  DEFAULT_SCHEDULING_POLICY,
  type SchedulingPolicy,
} from '@shared/domain/scheduling-policy';
import type { EventListFilter, EventRecord, EventWriteModel } from './event.repository';

export function toEventDto(record: EventRecord): EventDto {
  return {
    id: record.id,
    title: record.title,
    roomId: record.roomId,
    date: record.date,
    startTime: record.startTime,
    endTime: record.endTime,
    pax: record.pax,
    status: record.status,
    specialNotes: record.specialNotes,
    cancelReason: record.cancelReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    createdByName: record.createdByName,
    updatedByName: record.updatedByName,
  };
}

function toWriteModel(input: CreateEventInput | UpdateEventInput): EventWriteModel {
  return {
    title: input.title,
    roomId: input.roomId,
    date: toIsoDate(input.date),
    startTime: toClockTime(input.startTime),
    endTime: toClockTime(input.endTime),
    pax: input.pax,
    status: input.status,
    specialNotes: input.specialNotes,
    // A booking that is not cancelled carries no cancellation reason, so reverting a
    // cancellation cannot leave a stale explanation behind.
    cancelReason: input.status === 'Cancelado' ? input.cancelReason : '',
  };
}

export class EventService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly policy: SchedulingPolicy = DEFAULT_SCHEDULING_POLICY,
  ) {}

  async list(filter: EventListFilter): Promise<EventDto[]> {
    const records = await this.uow.repositories.events.list(filter);
    return records.map(toEventDto);
  }

  async getById(id: string): Promise<EventDto> {
    const record = await this.uow.repositories.events.findById(id);
    if (!record) throw AppError.notFound('Evento', id);
    return toEventDto(record);
  }

  async create(input: CreateEventInput, actorId: string): Promise<EventDto> {
    const data = toWriteModel(input);

    const record = await this.uow.transaction(
      async (ctx) => {
        await this.assertBookable(ctx, data, null);
        return ctx.events.create(data, actorId);
      },
      { serializable: true },
    );

    return toEventDto(record);
  }

  async update(id: string, input: UpdateEventInput, actorId: string): Promise<EventDto> {
    const data = toWriteModel(input);

    const record = await this.uow.transaction(
      async (ctx) => {
        const existing = await ctx.events.findById(id);
        if (!existing) throw AppError.notFound('Evento', id);

        await this.assertBookable(ctx, data, id);
        return ctx.events.update(id, data, actorId);
      },
      { serializable: true },
    );

    return toEventDto(record);
  }

  async delete(id: string): Promise<void> {
    const existing = await this.uow.repositories.events.findById(id);
    if (!existing) throw AppError.notFound('Evento', id);
    await this.uow.repositories.events.delete(id);
  }

  /**
   * The write-path guard: the room must exist, have room for the party, and be free.
   *
   * Runs inside the caller's transaction so the conflict read and the subsequent
   * write are atomic. Checking here rather than in the route means every path into
   * the database goes through the same rules.
   */
  private async assertBookable(
    ctx: RepositoryContext,
    data: EventWriteModel,
    editingEventId: string | null,
  ): Promise<void> {
    const room = await ctx.rooms.findById(data.roomId);
    if (!room) {
      throw AppError.validation('El salón seleccionado no existe.', { roomId: data.roomId });
    }

    // A cancelled booking occupies nothing, so neither capacity nor availability
    // can stop it. Staff must always be able to record a cancellation.
    if (data.status === 'Cancelado') return;

    if (!room.active) {
      throw AppError.validation('Ese salón está fuera de servicio.', { roomId: data.roomId });
    }

    if (this.policy.enforceRoomCapacity && data.pax > room.capacity) {
      throw new AppError(
        'ROOM_CAPACITY_EXCEEDED',
        `${room.name} admite ${room.capacity} personas y el evento tiene ${data.pax}.`,
        { roomId: room.id, capacity: room.capacity, pax: data.pax },
      );
    }

    const candidate: SchedulableEvent = {
      // A create has no id yet; a sentinel that cannot match a real UUID keeps the
      // domain's self-comparison guard meaningful without special-casing it there.
      id: editingEventId ?? '__new__',
      roomId: data.roomId,
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime,
      status: data.status,
    };

    const occupying = await ctx.events.findOccupyingRoomOnDate(data.roomId, data.date);
    const conflict = findScheduleConflict(candidate, occupying, this.policy);

    if (conflict) {
      throw new AppError(
        'ROOM_UNAVAILABLE',
        `${room.name} ya está ocupado en ese horario. Se requieren ${this.policy.bufferMinutes} minutos de limpieza entre eventos.`,
        {
          conflictingEventId: conflict.conflictingEventId,
          gapMinutes: conflict.gapMinutes,
          bufferMinutes: this.policy.bufferMinutes,
        },
      );
    }
  }
}
