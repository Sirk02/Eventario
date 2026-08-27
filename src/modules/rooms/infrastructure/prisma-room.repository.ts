import type { PrismaTransactionClient } from '@server/database';
import type {
  RoomRecord,
  RoomRepository,
  RoomWriteModel,
} from '../application/room.repository';

const RECORD_SELECT = { id: true, name: true, capacity: true, active: true } as const;

export class PrismaRoomRepository implements RoomRepository {
  constructor(private readonly db: PrismaTransactionClient) {}

  async findById(id: string): Promise<RoomRecord | null> {
    return this.db.room.findUnique({ where: { id }, select: RECORD_SELECT });
  }

  async list(includeInactive = false): Promise<RoomRecord[]> {
    return this.db.room.findMany({
      where: includeInactive ? {} : { active: true },
      select: RECORD_SELECT,
      orderBy: { name: 'asc' },
    });
  }

  async create(data: RoomWriteModel): Promise<RoomRecord> {
    return this.db.room.create({ data, select: RECORD_SELECT });
  }

  async update(id: string, data: RoomWriteModel): Promise<RoomRecord> {
    return this.db.room.update({ where: { id }, data, select: RECORD_SELECT });
  }

  async hasEvents(id: string): Promise<boolean> {
    const found = await this.db.event.findFirst({ where: { roomId: id }, select: { id: true } });
    return found !== null;
  }

  async delete(id: string): Promise<void> {
    await this.db.room.delete({ where: { id } });
  }
}
