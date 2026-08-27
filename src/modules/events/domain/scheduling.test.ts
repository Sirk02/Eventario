import { describe, expect, it } from 'vitest';
import { toClockTime, toIsoDate } from '@shared/time/time';
import { findScheduleConflict } from './scheduling';
import { DEFAULT_SCHEDULING_POLICY } from '@shared/domain/scheduling-policy';
import type { SchedulableEvent } from './event.entity';

const POLICY = DEFAULT_SCHEDULING_POLICY; // 30-minute buffer

function ev(
  id: string,
  startTime: string,
  endTime: string,
  overrides: Partial<SchedulableEvent> = {},
): SchedulableEvent {
  return {
    id,
    roomId: 'room-1',
    date: toIsoDate('2026-03-14'),
    startTime: toClockTime(startTime),
    endTime: toClockTime(endTime),
    status: 'Reservado',
    ...overrides,
  };
}

describe('findScheduleConflict', () => {
  it('allows a booking into an empty room', () => {
    expect(findScheduleConflict(ev('new', '12:00', '14:00'), [], POLICY)).toBeNull();
  });

  it('rejects a booking that plainly overlaps another', () => {
    const existing = [ev('a', '12:00', '14:00')];
    const conflict = findScheduleConflict(ev('new', '13:00', '15:00'), existing, POLICY);
    expect(conflict?.conflictingEventId).toBe('a');
    expect(conflict!.gapMinutes).toBeLessThan(0);
  });

  it('rejects a booking that starts exactly when the previous one ends', () => {
    // Back-to-back leaves zero minutes to clean the room.
    const existing = [ev('a', '12:00', '14:00')];
    expect(findScheduleConflict(ev('new', '14:00', '16:00'), existing, POLICY)).not.toBeNull();
  });

  it('rejects a booking that leaves less than the full buffer', () => {
    const existing = [ev('a', '12:00', '14:00')];
    expect(findScheduleConflict(ev('new', '14:29', '16:00'), existing, POLICY)).not.toBeNull();
  });

  it('allows a booking that leaves exactly the buffer', () => {
    const existing = [ev('a', '12:00', '14:00')];
    expect(findScheduleConflict(ev('new', '14:30', '16:00'), existing, POLICY)).toBeNull();
  });

  it('enforces the buffer symmetrically when the new booking comes first', () => {
    const existing = [ev('a', '14:30', '16:00')];
    // Ends at 14:00, leaving exactly 30 minutes before the existing 14:30 start.
    expect(findScheduleConflict(ev('new', '12:00', '14:00'), existing, POLICY)).toBeNull();
    // Ends at 14:01, leaving only 29.
    expect(findScheduleConflict(ev('new', '12:00', '14:01'), existing, POLICY)).not.toBeNull();
  });

  it('ignores cancelled bookings, which release the room immediately', () => {
    const existing = [ev('a', '12:00', '14:00', { status: 'Cancelado' })];
    expect(findScheduleConflict(ev('new', '12:00', '14:00'), existing, POLICY)).toBeNull();
  });

  it('never blocks a cancellation, even one that overlaps everything', () => {
    const existing = [ev('a', '12:00', '14:00')];
    const cancelling = ev('new', '12:00', '14:00', { status: 'Cancelado' });
    expect(findScheduleConflict(cancelling, existing, POLICY)).toBeNull();
  });

  it('does not let an edited booking collide with its own former self', () => {
    const existing = [ev('a', '12:00', '14:00')];
    const edited = ev('a', '12:30', '14:30'); // same id, shifted times
    expect(findScheduleConflict(edited, existing, POLICY)).toBeNull();
  });

  it('ignores bookings in other rooms', () => {
    const existing = [ev('a', '12:00', '14:00', { roomId: 'room-2' })];
    expect(findScheduleConflict(ev('new', '12:00', '14:00'), existing, POLICY)).toBeNull();
  });

  it('ignores bookings on other dates', () => {
    const existing = [ev('a', '12:00', '14:00', { date: toIsoDate('2026-03-15') })];
    expect(findScheduleConflict(ev('new', '12:00', '14:00'), existing, POLICY)).toBeNull();
  });

  it('detects a booking fully contained inside another', () => {
    const existing = [ev('a', '10:00', '20:00')];
    expect(findScheduleConflict(ev('new', '13:00', '14:00'), existing, POLICY)).not.toBeNull();
  });

  it('detects a booking that fully contains another', () => {
    const existing = [ev('a', '13:00', '14:00')];
    expect(findScheduleConflict(ev('new', '10:00', '20:00'), existing, POLICY)).not.toBeNull();
  });

  it('reports the gap so the UI can explain how far off the booking is', () => {
    const existing = [ev('a', '12:00', '14:00')];
    const conflict = findScheduleConflict(ev('new', '14:10', '16:00'), existing, POLICY);
    expect(conflict?.gapMinutes).toBe(10);
  });

  it('honours a zero-buffer policy, allowing back-to-back bookings', () => {
    const existing = [ev('a', '12:00', '14:00')];
    const noBuffer = { ...POLICY, bufferMinutes: 0 };
    expect(findScheduleConflict(ev('new', '14:00', '16:00'), existing, noBuffer)).toBeNull();
    expect(findScheduleConflict(ev('new', '13:59', '16:00'), existing, noBuffer)).not.toBeNull();
  });

  it('scans every existing booking, not just the first', () => {
    const existing = [ev('a', '08:00', '09:00'), ev('b', '12:00', '14:00')];
    expect(findScheduleConflict(ev('new', '13:00', '15:00'), existing, POLICY)?.conflictingEventId)
      .toBe('b');
  });
});
