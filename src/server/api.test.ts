import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp, TEST_PASSWORD, type TestHarness } from '../testing/build-test-app';

let h: TestHarness;

beforeEach(async () => {
  h = await buildTestApp();
});

/** Logs in and returns the session cookie for subsequent requests. */
async function login(username: string): Promise<string> {
  const res = await request(h.app)
    .post('/api/auth/login')
    .send({ username, password: TEST_PASSWORD })
    .expect(200);

  const cookies = res.headers['set-cookie'] as unknown as string[];
  expect(cookies, 'login should set a session cookie').toBeDefined();
  return cookies[0]!;
}

const booking = (overrides: Record<string, unknown> = {}) => ({
  title: 'Cena de Aniversario',
  roomId: h.roomId,
  date: '2026-03-14',
  startTime: '12:00',
  endTime: '14:00',
  pax: 20,
  status: 'Reservado',
  specialNotes: '',
  cancelReason: '',
  ...overrides,
});

describe('authentication', () => {
  it('rejects an anonymous request to the events API', async () => {
    const res = await request(h.app).get('/api/events').expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('accepts valid credentials and sets an httpOnly session cookie', async () => {
    const res = await request(h.app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: TEST_PASSWORD })
      .expect(200);

    expect(res.body.user.username).toBe('admin');
    expect(res.body.user.role).toBe('admin');
    // The password hash must never reach the client.
    expect(JSON.stringify(res.body)).not.toContain('scrypt');

    const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
  });

  it('rejects a wrong password', async () => {
    const res = await request(h.app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'contrasena-equivocada' })
      .expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('gives the same message for an unknown user as for a wrong password', async () => {
    const unknown = await request(h.app)
      .post('/api/auth/login')
      .send({ username: 'fantasma', password: 'contrasena-equivocada' })
      .expect(401);
    const wrongPassword = await request(h.app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'contrasena-equivocada' })
      .expect(401);

    // Identical responses, so the API cannot be used to enumerate valid usernames.
    expect(unknown.body).toEqual(wrongPassword.body);
  });

  it('refuses a deactivated account', async () => {
    await h.users.setActive(h.staffId, false);
    await request(h.app)
      .post('/api/auth/login')
      .send({ username: 'mesero', password: TEST_PASSWORD })
      .expect(401);
  });

  it('invalidates the session on logout', async () => {
    const cookie = await login('admin');
    await request(h.app).get('/api/events').set('Cookie', cookie).expect(200);
    await request(h.app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    await request(h.app).get('/api/events').set('Cookie', cookie).expect(401);
  });

  it('reports the current user via /me', async () => {
    const cookie = await login('mesero');
    const res = await request(h.app).get('/api/auth/me').set('Cookie', cookie).expect(200);
    expect(res.body.user).toMatchObject({ username: 'mesero', role: 'staff' });
  });

  it('ignores a forged session cookie', async () => {
    await request(h.app)
      .get('/api/events')
      .set('Cookie', 'eventario_session=un-token-inventado')
      .expect(401);
  });
});

describe('role enforcement', () => {
  it('lets an admin create a room', async () => {
    const cookie = await login('admin');
    await request(h.app)
      .post('/api/rooms')
      .set('Cookie', cookie)
      .send({ name: 'Terraza', capacity: 40 })
      .expect(201);
  });

  it('forbids staff from creating a room', async () => {
    const cookie = await login('mesero');
    const res = await request(h.app)
      .post('/api/rooms')
      .set('Cookie', cookie)
      .send({ name: 'Terraza', capacity: 40 })
      .expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('forbids staff from deleting an event but allows cancelling it', async () => {
    const staffCookie = await login('mesero');
    const created = await request(h.app)
      .post('/api/events')
      .set('Cookie', staffCookie)
      .send(booking())
      .expect(201);

    await request(h.app)
      .delete(`/api/events/${created.body.id}`)
      .set('Cookie', staffCookie)
      .expect(403);

    await request(h.app)
      .put(`/api/events/${created.body.id}`)
      .set('Cookie', staffCookie)
      .send(booking({ status: 'Cancelado', cancelReason: 'El cliente canceló.' }))
      .expect(200);
  });

  it('returns 401 rather than 403 for an anonymous admin-only request', async () => {
    // A logged-out user should be told to log in, not that they lack permission.
    const res = await request(h.app).post('/api/rooms').send({ name: 'X', capacity: 5 });
    expect(res.status).toBe(401);
  });
});

describe('booking rules over HTTP', () => {
  it('creates a booking and records who made it', async () => {
    const cookie = await login('mesero');
    const res = await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking())
      .expect(201);

    expect(res.body).toMatchObject({ title: 'Cena de Aniversario', pax: 20 });
    expect(res.body.createdByName).toBeTruthy();
  });

  it('rejects a booking that violates the cleaning buffer', async () => {
    const cookie = await login('mesero');
    await request(h.app).post('/api/events').set('Cookie', cookie).send(booking()).expect(201);

    const res = await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ startTime: '14:15', endTime: '16:00' }))
      .expect(409);

    expect(res.body.error.code).toBe('ROOM_UNAVAILABLE');
    expect(res.body.error.details.bufferMinutes).toBe(30);
  });

  it('allows a booking that respects the buffer', async () => {
    const cookie = await login('mesero');
    await request(h.app).post('/api/events').set('Cookie', cookie).send(booking()).expect(201);
    await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ startTime: '14:30', endTime: '16:00' }))
      .expect(201);
  });

  it('rejects a party larger than the room', async () => {
    const cookie = await login('mesero');
    const res = await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ roomId: h.smallRoomId, pax: 50 }))
      .expect(422);

    expect(res.body.error.code).toBe('ROOM_CAPACITY_EXCEEDED');
  });

  it('requires a reason when cancelling', async () => {
    const cookie = await login('mesero');
    const res = await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ status: 'Cancelado', cancelReason: '   ' }))
      .expect(400);

    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('rejects an end time at or before the start time', async () => {
    const cookie = await login('mesero');
    await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ startTime: '14:00', endTime: '12:00' }))
      .expect(400);
    await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ startTime: '14:00', endTime: '14:00' }))
      .expect(400);
  });

  it('rejects a malformed date or time outright', async () => {
    const cookie = await login('mesero');
    await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ date: '14/03/2026' }))
      .expect(400);
    await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ startTime: '25:00' }))
      .expect(400);
  });

  it('rejects a booking in a room that does not exist', async () => {
    const cookie = await login('mesero');
    // The demo shipped seed events pointing at rooms 4 and 5, which existed nowhere.
    const res = await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ roomId: 'room-inexistente' }))
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('lets a booking be edited without colliding with itself', async () => {
    const cookie = await login('mesero');
    const created = await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking())
      .expect(201);

    await request(h.app)
      .put(`/api/events/${created.body.id}`)
      .set('Cookie', cookie)
      .send(booking({ pax: 25, startTime: '12:30', endTime: '14:30' }))
      .expect(200);
  });

  it('clears the cancellation reason when a booking is reinstated', async () => {
    const cookie = await login('mesero');
    const created = await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ status: 'Cancelado', cancelReason: 'Lluvia.' }))
      .expect(201);

    const reinstated = await request(h.app)
      .put(`/api/events/${created.body.id}`)
      .set('Cookie', cookie)
      .send(booking({ status: 'Reservado' }))
      .expect(200);

    expect(reinstated.body.cancelReason).toBe('');
  });

  it('filters events by date range', async () => {
    const cookie = await login('mesero');
    await request(h.app).post('/api/events').set('Cookie', cookie).send(booking()).expect(201);
    await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ date: '2026-04-20' }))
      .expect(201);

    const res = await request(h.app)
      .get('/api/events?from=2026-03-01&to=2026-03-31')
      .set('Cookie', cookie)
      .expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].date).toBe('2026-03-14');
  });

  it('returns 404 for an unknown event', async () => {
    const cookie = await login('mesero');
    await request(h.app).get('/api/events/no-existe').set('Cookie', cookie).expect(404);
  });
});

describe('rooms', () => {
  it('refuses to delete a room that has events, suggesting deactivation', async () => {
    const adminCookie = await login('admin');
    await request(h.app).post('/api/events').set('Cookie', adminCookie).send(booking()).expect(201);

    const res = await request(h.app)
      .delete(`/api/rooms/${h.roomId}`)
      .set('Cookie', adminCookie)
      .expect(409);

    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('deletes an unused room', async () => {
    const adminCookie = await login('admin');
    const created = await request(h.app)
      .post('/api/rooms')
      .set('Cookie', adminCookie)
      .send({ name: 'Sin Uso', capacity: 12 })
      .expect(201);

    await request(h.app)
      .delete(`/api/rooms/${created.body.id}`)
      .set('Cookie', adminCookie)
      .expect(204);
  });

  it('hides inactive rooms by default', async () => {
    const adminCookie = await login('admin');
    await request(h.app)
      .put(`/api/rooms/${h.smallRoomId}`)
      .set('Cookie', adminCookie)
      .send({ name: 'Salón Pequeño', capacity: 10, active: false })
      .expect(200);

    const visible = await request(h.app).get('/api/rooms').set('Cookie', adminCookie).expect(200);
    expect(visible.body.map((r: { id: string }) => r.id)).not.toContain(h.smallRoomId);

    const all = await request(h.app)
      .get('/api/rooms?includeInactive=true')
      .set('Cookie', adminCookie)
      .expect(200);
    expect(all.body.map((r: { id: string }) => r.id)).toContain(h.smallRoomId);
  });

  it('refuses to book an inactive room', async () => {
    const adminCookie = await login('admin');
    await request(h.app)
      .put(`/api/rooms/${h.smallRoomId}`)
      .set('Cookie', adminCookie)
      .send({ name: 'Salón Pequeño', capacity: 10, active: false })
      .expect(200);

    await request(h.app)
      .post('/api/events')
      .set('Cookie', adminCookie)
      .send(booking({ roomId: h.smallRoomId, pax: 5 }))
      .expect(400);
  });
});

describe('error handling', () => {
  it('returns a structured 404 for an unknown API path', async () => {
    const res = await request(h.app).get('/api/no-such-thing').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('never leaks a stack trace', async () => {
    const res = await request(h.app).get('/api/events').expect(401);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.ts:/);
  });

  it('rejects an oversized request body', async () => {
    const cookie = await login('admin');
    const res = await request(h.app)
      .post('/api/events')
      .set('Cookie', cookie)
      .send(booking({ specialNotes: 'x'.repeat(200_000) }));
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
