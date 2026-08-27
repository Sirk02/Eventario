import type { CreateRoomInput, RoomDto, UpdateRoomInput } from '@shared/contracts/room.contract';
import { AppError } from '@shared/domain/errors';
import type { UnitOfWork } from '@shared/domain/unit-of-work';
import type { RoomRecord } from './room.repository';

export function toRoomDto(record: RoomRecord): RoomDto {
  return {
    id: record.id,
    name: record.name,
    capacity: record.capacity,
    active: record.active,
  };
}

export class RoomService {
  constructor(private readonly uow: UnitOfWork) {}

  async list(includeInactive = false): Promise<RoomDto[]> {
    const records = await this.uow.repositories.rooms.list(includeInactive);
    return records.map(toRoomDto);
  }

  async getById(id: string): Promise<RoomDto> {
    const record = await this.uow.repositories.rooms.findById(id);
    if (!record) throw AppError.notFound('Salón', id);
    return toRoomDto(record);
  }

  async create(input: CreateRoomInput): Promise<RoomDto> {
    const record = await this.uow.repositories.rooms.create({
      name: input.name,
      capacity: input.capacity,
      active: input.active,
    });
    return toRoomDto(record);
  }

  async update(id: string, input: UpdateRoomInput): Promise<RoomDto> {
    const existing = await this.uow.repositories.rooms.findById(id);
    if (!existing) throw AppError.notFound('Salón', id);

    const record = await this.uow.repositories.rooms.update(id, {
      name: input.name,
      capacity: input.capacity,
      active: input.active,
    });
    return toRoomDto(record);
  }

  /**
   * Removes a room, but only while nothing references it.
   *
   * A room with history is deactivated instead of deleted: a kitchen report from
   * last March must still be able to say which room the party was in. Deleting the
   * row would either orphan those events or cascade them away silently.
   */
  async delete(id: string): Promise<void> {
    const existing = await this.uow.repositories.rooms.findById(id);
    if (!existing) throw AppError.notFound('Salón', id);

    if (await this.uow.repositories.rooms.hasEvents(id)) {
      throw new AppError(
        'CONFLICT',
        `${existing.name} tiene eventos registrados y no puede eliminarse. Desactívalo para retirarlo de las reservaciones.`,
        { roomId: id },
      );
    }

    await this.uow.repositories.rooms.delete(id);
  }
}
