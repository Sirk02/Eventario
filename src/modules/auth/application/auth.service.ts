import type {
  ChangePasswordInput,
  CreateUserInput,
  LoginInput,
  UserDto,
} from '@shared/contracts/auth.contract';
import { AppError } from '@shared/domain/errors';
import { hashPassword, spendDummyVerification, verifyPassword } from '../domain/password';
import { hashSessionToken, issueSessionToken } from '../domain/session-token';
import type {
  SessionRepository,
  UserRecord,
  UserRepository,
} from './auth.repository';

export function toUserDto(record: UserRecord): UserDto {
  return {
    id: record.id,
    username: record.username,
    displayName: record.displayName,
    role: record.role,
    active: record.active,
  };
}

export interface LoginResult {
  readonly user: UserDto;
  /** Raw token for the session cookie. Never logged, never returned in a body. */
  readonly token: string;
  readonly expiresAt: Date;
}

/** The authenticated caller, attached to each request by the auth middleware. */
export interface AuthenticatedUser {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly role: UserDto['role'];
}

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly sessionTtlHours: number,
  ) {}

  /**
   * Verifies credentials and opens a session.
   *
   * Every failure path returns the same message and costs roughly the same time: a
   * missing user still pays for a scrypt verification, and a deactivated account is
   * indistinguishable from a wrong password. Otherwise the response would tell an
   * attacker which usernames are real.
   */
  async login(input: LoginInput, now: Date = new Date()): Promise<LoginResult> {
    const invalid = () =>
      new AppError('UNAUTHENTICATED', 'Usuario o contraseña incorrectos.');

    const user = await this.users.findByUsername(input.username);

    if (!user) {
      await spendDummyVerification(input.password);
      throw invalid();
    }

    const passwordMatches = await verifyPassword(input.password, user.passwordHash);
    if (!passwordMatches || !user.active) throw invalid();

    const { token, tokenHash } = issueSessionToken();
    const expiresAt = new Date(now.getTime() + this.sessionTtlHours * 60 * 60 * 1000);

    await this.sessions.create({ tokenHash, userId: user.id, expiresAt });

    return { user: toUserDto(user), token, expiresAt };
  }

  /** Resolves a cookie token to a live user, or null. Runs on every request. */
  async authenticate(token: string, now: Date = new Date()): Promise<AuthenticatedUser | null> {
    const session = await this.sessions.findValidByTokenHash(hashSessionToken(token), now);
    if (!session) return null;

    // An account deactivated mid-session loses access at its next request rather
    // than whenever its session happens to expire.
    if (!session.user.active) {
      await this.sessions.deleteAllForUser(session.userId);
      return null;
    }

    return {
      id: session.user.id,
      username: session.user.username,
      displayName: session.user.displayName,
      role: session.user.role,
    };
  }

  async logout(token: string): Promise<void> {
    await this.sessions.deleteByTokenHash(hashSessionToken(token));
  }

  async listUsers(): Promise<UserDto[]> {
    const records = await this.users.list();
    return records.map(toUserDto);
  }

  async createUser(input: CreateUserInput): Promise<UserDto> {
    const existing = await this.users.findByUsername(input.username);
    if (existing) {
      throw new AppError('CONFLICT', 'Ese nombre de usuario ya está en uso.', {
        username: input.username,
      });
    }

    const record = await this.users.create({
      username: input.username,
      displayName: input.displayName,
      passwordHash: await hashPassword(input.password),
      role: input.role,
    });

    return toUserDto(record);
  }

  /**
   * Changes the caller's own password and drops every session they hold.
   *
   * Invalidating sessions is the point: if the password was changed because it may
   * have been compromised, leaving old sessions alive would defeat the exercise. The
   * caller simply logs in again.
   */
  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) throw AppError.notFound('Usuario', userId);

    const matches = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError('UNAUTHENTICATED', 'La contraseña actual es incorrecta.');
    }

    await this.users.updatePasswordHash(userId, await hashPassword(input.newPassword));
    await this.sessions.deleteAllForUser(userId);
  }

  /** Deactivating a user also revokes their live sessions immediately. */
  async setUserActive(userId: string, active: boolean): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) throw AppError.notFound('Usuario', userId);

    await this.users.setActive(userId, active);
    if (!active) await this.sessions.deleteAllForUser(userId);
  }

  async purgeExpiredSessions(now: Date = new Date()): Promise<number> {
    return this.sessions.deleteExpired(now);
  }
}
