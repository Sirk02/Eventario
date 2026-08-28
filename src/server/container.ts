import { AuthService } from '@modules/auth/application/auth.service';
import {
  PrismaSessionRepository,
  PrismaUserRepository,
} from '@modules/auth/infrastructure/prisma-auth.repository';
import { EventService } from '@modules/events/application/event.service';
import { RoomService } from '@modules/rooms/application/room.service';
import { DEFAULT_SCHEDULING_POLICY } from '@shared/domain/scheduling-policy';
import { config } from './config';
import { prisma } from './database';
import { unitOfWork } from './unit-of-work';

/**
 * Composition root: the one place concrete implementations are chosen and wired.
 *
 * Every module below depends on interfaces, so this file is the only thing that
 * knows which database the app talks to. Swapping storage, or standing a module up in
 * a test with fakes, means changing wiring here rather than editing the modules —
 * which is how this project moved from SQL Server to MariaDB to SQLite without any
 * service, route or component changing.
 */
export interface Container {
  readonly events: EventService;
  readonly rooms: RoomService;
  readonly auth: AuthService;
}

export function createContainer(): Container {
  return {
    events: new EventService(unitOfWork, DEFAULT_SCHEDULING_POLICY),
    rooms: new RoomService(unitOfWork),
    auth: new AuthService(
      new PrismaUserRepository(prisma),
      new PrismaSessionRepository(prisma),
      config.SESSION_TTL_HOURS,
    ),
  };
}
