import type { UserRole } from '@shared/contracts/auth.contract';
import type { PrismaTransactionClient } from '@server/database';
import type {
  CreateUserData,
  SessionRecord,
  SessionRepository,
  UserRecord,
  UserRepository,
} from '../application/auth.repository';

const USER_SELECT = {
  id: true,
  username: true,
  displayName: true,
  passwordHash: true,
  role: true,
  active: true,
} as const;

type UserRow = {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
};

/**
 * No cast: `role` is a native MariaDB ENUM, so Prisma already returns the exact union
 * the contract declares. `schema-contract-guard.ts` fails compilation if they diverge.
 */
function toUserRecord(row: UserRow): UserRecord {
  return row;
}

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: PrismaTransactionClient) {}

  async findByUsername(username: string): Promise<UserRecord | null> {
    const row = await this.db.user.findUnique({
      where: { username: username.toLowerCase() },
      select: USER_SELECT,
    });
    return row ? toUserRecord(row) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.db.user.findUnique({ where: { id }, select: USER_SELECT });
    return row ? toUserRecord(row) : null;
  }

  async list(): Promise<UserRecord[]> {
    const rows = await this.db.user.findMany({
      select: USER_SELECT,
      orderBy: { displayName: 'asc' },
    });
    return rows.map(toUserRecord);
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    const row = await this.db.user.create({
      data: { ...data, username: data.username.toLowerCase() },
      select: USER_SELECT,
    });
    return toUserRecord(row);
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.db.user.update({ where: { id }, data: { passwordHash } });
  }

  async setActive(id: string, active: boolean): Promise<void> {
    await this.db.user.update({ where: { id }, data: { active } });
  }
}

export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly db: PrismaTransactionClient) {}

  async create(data: { tokenHash: string; userId: string; expiresAt: Date }): Promise<void> {
    await this.db.session.create({ data });
  }

  async findValidByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null> {
    const row = await this.db.session.findFirst({
      // Expiry is filtered in SQL so an expired session can never be resurrected by a
      // clock skew between reading the row and checking it in JS.
      where: { tokenHash, expiresAt: { gt: now } },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        user: { select: USER_SELECT },
      },
    });

    if (!row) return null;
    return {
      id: row.id,
      userId: row.userId,
      expiresAt: row.expiresAt,
      user: toUserRecord(row.user),
    };
  }

  async deleteByTokenHash(tokenHash: string): Promise<void> {
    await this.db.session.deleteMany({ where: { tokenHash } });
  }

  async deleteAllForUser(userId: string): Promise<void> {
    await this.db.session.deleteMany({ where: { userId } });
  }

  async deleteExpired(now: Date): Promise<number> {
    const result = await this.db.session.deleteMany({ where: { expiresAt: { lte: now } } });
    return result.count;
  }
}
