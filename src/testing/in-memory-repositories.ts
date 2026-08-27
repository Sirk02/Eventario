import type {
  CreateUserData,
  SessionRecord,
  SessionRepository,
  UserRecord,
  UserRepository,
} from '@modules/auth/application/auth.repository';
import type {
  EventListFilter,
  EventRecord,
  EventRepository,
  EventWriteModel,
} from '@modules/events/application/event.repository';
import type { SchedulableEvent } from '@modules/events/domain/event.entity';
import type {
  RoomRecord,
  RoomRepository,
  RoomWriteModel,
} from '@modules/rooms/application/room.repository';
import type { RepositoryContext, UnitOfWork } from '@shared/domain/unit-of-work';
import type { IsoDate } from '@shared/time/time';

/**
 * In-memory implementations of every storage port, for tests.
 *
 * These exist because the application layer depends on interfaces rather than on
 * Prisma: the full HTTP stack — routing, validation, auth, error translation — can
 * be exercised with no SQL Server anywhere, which keeps the suite fast and runnable
 * on a developer machine that has never connected to the restaurant's database.
 *
 * They are deliberately naive. They are not a second implementation to maintain;
 * they are the smallest thing that satisfies the contract.
 */

let counter = 0;
const nextId = (prefix: string) => `${prefix}-${++counter}`;

export class InMemoryEventRepository implements EventRepository {
  readonly rows = new Map<string, EventRecord>();

  async findById(id: string): Promise<EventRecord | null> {
    return this.rows.get(id) ?? null;
  }

  async list(filter: EventListFilter): Promise<EventRecord[]> {
    return [...this.rows.values()]
      .filter((e) => (filter.roomId ? e.roomId === filter.roomId : true))
      .filter((e) => (filter.from ? e.date >= filter.from : true))
      .filter((e) => (filter.to ? e.date <= filter.to : true))
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  }

  /**
   * `forUpdate` is accepted and ignored: a Map cannot take a row lock. Tests that
   * need to prove the locking behaviour run against a real database, in
   * src/server/concurrency.integration.test.ts.
   */
  async findOccupyingRoomOnDate(
    roomId: string,
    date: IsoDate,
    _options?: { readonly forUpdate?: boolean },
  ): Promise<SchedulableEvent[]> {
    return [...this.rows.values()]
      .filter((e) => e.roomId === roomId && e.date === date && e.status !== 'Cancelado')
      .map((e) => ({
        id: e.id,
        roomId: e.roomId,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        status: e.status,
      }));
  }

  async create(data: EventWriteModel, actorId: string): Promise<EventRecord> {
    const now = new Date();
    const record: EventRecord = {
      ...data,
      id: nextId('event'),
      createdAt: now,
      updatedAt: now,
      createdByName: actorId,
      updatedByName: actorId,
    };
    this.rows.set(record.id, record);
    return record;
  }

  async update(id: string, data: EventWriteModel, actorId: string): Promise<EventRecord> {
    const existing = this.rows.get(id);
    if (!existing) throw new Error(`No such event: ${id}`);
    const record: EventRecord = {
      ...existing,
      ...data,
      updatedAt: new Date(),
      updatedByName: actorId,
    };
    this.rows.set(id, record);
    return record;
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

export class InMemoryRoomRepository implements RoomRepository {
  readonly rows = new Map<string, RoomRecord>();

  constructor(seed: readonly RoomRecord[] = []) {
    for (const room of seed) this.rows.set(room.id, room);
  }

  async findById(id: string): Promise<RoomRecord | null> {
    return this.rows.get(id) ?? null;
  }

  async list(includeInactive = false): Promise<RoomRecord[]> {
    return [...this.rows.values()]
      .filter((r) => includeInactive || r.active)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async create(data: RoomWriteModel): Promise<RoomRecord> {
    const record: RoomRecord = { ...data, id: nextId('room') };
    this.rows.set(record.id, record);
    return record;
  }

  async update(id: string, data: RoomWriteModel): Promise<RoomRecord> {
    const record: RoomRecord = { ...data, id };
    this.rows.set(id, record);
    return record;
  }

  private eventsRepo: InMemoryEventRepository | null = null;

  /** Lets `hasEvents` see the event store without a real foreign key. */
  linkEvents(events: InMemoryEventRepository): void {
    this.eventsRepo = events;
  }

  async hasEvents(id: string): Promise<boolean> {
    if (!this.eventsRepo) return false;
    return [...this.eventsRepo.rows.values()].some((e) => e.roomId === id);
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

export class InMemoryUserRepository implements UserRepository {
  readonly rows = new Map<string, UserRecord>();

  constructor(seed: readonly UserRecord[] = []) {
    for (const user of seed) this.rows.set(user.id, user);
  }

  async findByUsername(username: string): Promise<UserRecord | null> {
    return (
      [...this.rows.values()].find((u) => u.username === username.toLowerCase()) ?? null
    );
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.rows.get(id) ?? null;
  }

  async list(): Promise<UserRecord[]> {
    return [...this.rows.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    const record: UserRecord = { ...data, id: nextId('user'), active: true };
    this.rows.set(record.id, record);
    return record;
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    const existing = this.rows.get(id);
    if (existing) this.rows.set(id, { ...existing, passwordHash });
  }

  async setActive(id: string, active: boolean): Promise<void> {
    const existing = this.rows.get(id);
    if (existing) this.rows.set(id, { ...existing, active });
  }
}

export class InMemorySessionRepository implements SessionRepository {
  readonly rows = new Map<string, { userId: string; expiresAt: Date }>();

  constructor(private readonly users: InMemoryUserRepository) {}

  async create(data: { tokenHash: string; userId: string; expiresAt: Date }): Promise<void> {
    this.rows.set(data.tokenHash, { userId: data.userId, expiresAt: data.expiresAt });
  }

  async findValidByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null> {
    const row = this.rows.get(tokenHash);
    if (!row || row.expiresAt <= now) return null;

    const user = await this.users.findById(row.userId);
    if (!user) return null;

    return { id: tokenHash, userId: row.userId, expiresAt: row.expiresAt, user };
  }

  async deleteByTokenHash(tokenHash: string): Promise<void> {
    this.rows.delete(tokenHash);
  }

  async deleteAllForUser(userId: string): Promise<void> {
    for (const [hash, row] of this.rows) {
      if (row.userId === userId) this.rows.delete(hash);
    }
  }

  async deleteExpired(now: Date): Promise<number> {
    let removed = 0;
    for (const [hash, row] of this.rows) {
      if (row.expiresAt <= now) {
        this.rows.delete(hash);
        removed += 1;
      }
    }
    return removed;
  }
}

/**
 * Runs the callback directly with no isolation.
 *
 * Honest about its limits: this cannot reproduce the concurrent double-booking race
 * that SERIALIZABLE exists to prevent, so those tests verify the rule, not the lock.
 * Proving the locking behaviour needs a real SQL Server and belongs in an integration
 * suite run against one.
 */
export class InMemoryUnitOfWork implements UnitOfWork {
  constructor(readonly repositories: RepositoryContext) {}

  async transaction<T>(fn: (ctx: RepositoryContext) => Promise<T>): Promise<T> {
    return fn(this.repositories);
  }
}
