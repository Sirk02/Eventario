import type { Express } from 'express';
import { AuthService } from '@modules/auth/application/auth.service';
import type { UserRecord } from '@modules/auth/application/auth.repository';
import { hashPassword } from '@modules/auth/domain/password';
import { EventService } from '@modules/events/application/event.service';
import { DEFAULT_SCHEDULING_POLICY } from '@shared/domain/scheduling-policy';
import type { RoomRecord } from '@modules/rooms/application/room.repository';
import { RoomService } from '@modules/rooms/application/room.service';
import { createApp } from '@server/app';
import type { Container } from '@server/container';
import '@server/http-types';
import {
  InMemoryEventRepository,
  InMemoryRoomRepository,
  InMemorySessionRepository,
  InMemoryUnitOfWork,
  InMemoryUserRepository,
} from './in-memory-repositories';

export const TEST_PASSWORD = 'contrasena-de-prueba-larga';

export interface TestHarness {
  readonly app: Express;
  readonly container: Container;
  readonly events: InMemoryEventRepository;
  readonly rooms: InMemoryRoomRepository;
  readonly users: InMemoryUserRepository;
  readonly adminId: string;
  readonly staffId: string;
  readonly roomId: string;
  readonly smallRoomId: string;
}

/**
 * Builds the real Express app over in-memory storage.
 *
 * Everything above the repository ports is the production code path: the same
 * routes, the same validation, the same auth middleware, the same error handler.
 * Only the storage differs, so these tests catch wiring mistakes that unit tests on
 * the services alone would miss.
 */
export async function buildTestApp(): Promise<TestHarness> {
  const passwordHash = await hashPassword(TEST_PASSWORD);

  const seededUsers: UserRecord[] = [
    {
      id: 'user-admin',
      username: 'admin',
      displayName: 'Administradora',
      passwordHash,
      role: 'admin',
      active: true,
    },
    {
      id: 'user-staff',
      username: 'mesero',
      displayName: 'Mesero',
      passwordHash,
      role: 'staff',
      active: true,
    },
  ];

  const seededRooms: RoomRecord[] = [
    { id: 'room-cedro', name: 'Salón El Cedro', capacity: 60, active: true },
    { id: 'room-chico', name: 'Salón Pequeño', capacity: 10, active: true },
  ];

  const events = new InMemoryEventRepository();
  const rooms = new InMemoryRoomRepository(seededRooms);
  rooms.linkEvents(events);
  const users = new InMemoryUserRepository(seededUsers);
  const sessions = new InMemorySessionRepository(users);

  const uow = new InMemoryUnitOfWork({ events, rooms });

  const container: Container = {
    events: new EventService(uow, DEFAULT_SCHEDULING_POLICY),
    rooms: new RoomService(uow),
    auth: new AuthService(users, sessions, 12),
  };

  return {
    app: createApp(container),
    container,
    events,
    rooms,
    users,
    adminId: 'user-admin',
    staffId: 'user-staff',
    roomId: 'room-cedro',
    smallRoomId: 'room-chico',
  };
}
