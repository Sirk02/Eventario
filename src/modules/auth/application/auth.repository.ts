import type { UserRole } from '@shared/contracts/auth.contract';

export interface UserRecord {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly passwordHash: string;
  readonly role: UserRole;
  readonly active: boolean;
}

export interface SessionRecord {
  readonly id: string;
  readonly userId: string;
  readonly expiresAt: Date;
  readonly user: UserRecord;
}

export interface CreateUserData {
  readonly username: string;
  readonly displayName: string;
  readonly passwordHash: string;
  readonly role: UserRole;
}

export interface UserRepository {
  findByUsername(username: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  list(): Promise<UserRecord[]>;
  create(data: CreateUserData): Promise<UserRecord>;
  updatePasswordHash(id: string, passwordHash: string): Promise<void>;
  setActive(id: string, active: boolean): Promise<void>;
}

export interface SessionRepository {
  create(data: { tokenHash: string; userId: string; expiresAt: Date }): Promise<void>;
  /** Resolves a token hash to a live session, joining the user in one round trip. */
  findValidByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null>;
  deleteByTokenHash(tokenHash: string): Promise<void>;
  /** Invalidates every session for a user — used on password change and deactivation. */
  deleteAllForUser(userId: string): Promise<void>;
  /** Housekeeping for expired rows, which are dead weight rather than a risk. */
  deleteExpired(now: Date): Promise<number>;
}
