import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { EventService } from '@modules/events/application/event.service';
import { DEFAULT_SCHEDULING_POLICY } from '@shared/domain/scheduling-policy';
import { isAppError } from '@shared/domain/errors';
import type { CreateEventInput } from '@shared/contracts/event.contract';
import { toClockTime, toIsoDate } from '@shared/time/time';
import { prisma, disconnectDatabase } from './database';
import { unitOfWork } from './unit-of-work';

/**
 * Integration tests against a REAL database.
 *
 * The in-memory fakes cannot reproduce a lock, so the SERIALIZABLE guarantee — the
 * one thing standing between this app and a double-booked salón — was previously
 * asserted but never demonstrated. These tests demonstrate it.
 *
 * Skipped unless RUN_DB_TESTS=1, so the default suite stays runnable with no
 * infrastructure. See package.json `test:db`.
 */
const enabled = process.env['RUN_DB_TESTS'] === '1';

describe.skipIf(!enabled)('concurrent booking (real database)', () => {
  const events = new EventService(unitOfWork, DEFAULT_SCHEDULING_POLICY);
  let roomId: string;
  let actorId: string;

  beforeEach(async () => {
    // Order matters: events reference rooms and users.
    await prisma.event.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
    await prisma.room.deleteMany();

    const room = await prisma.room.create({
      data: { name: 'Salón de Prueba', capacity: 100, active: true },
    });
    roomId = room.id;

    const user = await prisma.user.create({
      data: {
        username: 'prueba',
        displayName: 'Usuaria de Prueba',
        passwordHash: 'scrypt$1$1$1$x$x',
        role: 'staff',
      },
    });
    actorId = user.id;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  const booking = (over: Partial<CreateEventInput> = {}): CreateEventInput => ({
    title: 'Evento',
    roomId,
    date: toIsoDate('2026-05-20'),
    startTime: toClockTime('12:00'),
    endTime: toClockTime('14:00'),
    pax: 30,
    status: 'Reservado',
    specialNotes: '',
    cancelReason: '',
    ...over,
  });

  it('persists a booking and reads it back intact', async () => {
    const created = await events.create(booking({ title: 'Cumpleaños de Ramón' }), actorId);
    const fetched = await events.getById(created.id);

    // Also proves utf8mb4 survives the full write/read round trip.
    expect(fetched.title).toBe('Cumpleaños de Ramón');
    expect(fetched.createdByName).toBe('Usuaria de Prueba');
  });

  it('lets exactly one of two simultaneous bookings win the same slot', async () => {
    // The race the app exists to prevent: two staff members hitting Guardar at the
    // same instant for the same room and overlapping times.
    const results = await Promise.allSettled([
      events.create(booking({ title: 'Reserva A' }), actorId),
      events.create(booking({ title: 'Reserva B', startTime: toClockTime('13:00'), endTime: toClockTime('15:00') }), actorId),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // And the database agrees: one row, not two.
    expect(await prisma.event.count()).toBe(1);
  });

  it('rejects the second booking with a usable error, not a raw database fault', async () => {
    await events.create(booking({ title: 'Primera' }), actorId);

    try {
      await events.create(booking({ title: 'Segunda', startTime: toClockTime('14:15'), endTime: toClockTime('16:00') }), actorId);
      expect.unreachable('the second booking should have been rejected');
    } catch (err) {
      // Staff must see "the room is busy", never a driver message.
      expect(isAppError(err)).toBe(true);
      if (isAppError(err)) expect(err.code).toBe('ROOM_UNAVAILABLE');
    }
  });

  it('allows ten simultaneous bookings that do not overlap', async () => {
    // Guards against over-locking: the isolation upgrade must not serialise the
    // whole table and turn independent bookings into a queue or a deadlock storm.
    const slots = Array.from({ length: 10 }, (_, i) => {
      const hour = String(8 + i).padStart(2, '0');
      return booking({
        title: `Evento ${i}`,
        startTime: toClockTime(`${hour}:00`),
        endTime: toClockTime(`${hour}:30`),
        date: toIsoDate(`2026-06-${String(i + 1).padStart(2, '0')}`),
      });
    });

    const results = await Promise.allSettled(slots.map((s) => events.create(s, actorId)));
    const failures = results.filter((r) => r.status === 'rejected');

    expect(failures, JSON.stringify(failures.map((f) => String(f.reason)))).toHaveLength(0);
    expect(await prisma.event.count()).toBe(10);
  });

  it('enforces the database CHECK constraints independently of the application', async () => {
    // Bypasses every service and validator, as a stray script or phpMyAdmin edit would.
    await expect(
      prisma.event.create({
        data: {
          title: 'Inválido',
          roomId,
          date: '20/05/2026', // wrong shape
          startTime: '12:00',
          endTime: '14:00',
          pax: 10,
          status: 'Reservado',
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.event.create({
        data: {
          title: 'Fin antes del inicio',
          roomId,
          date: '2026-05-20',
          startTime: '14:00',
          endTime: '12:00',
          pax: 10,
          status: 'Reservado',
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.event.create({
        data: {
          title: 'Cancelado sin motivo',
          roomId,
          date: '2026-05-20',
          startTime: '12:00',
          endTime: '14:00',
          pax: 10,
          status: 'Cancelado',
          cancelReason: '   ',
        },
      }),
    ).rejects.toThrow();
  });
});
