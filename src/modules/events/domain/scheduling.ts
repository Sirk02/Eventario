import { intervalsOverlap, type MinuteInterval } from '@shared/time/time';
import { occupiesRoom, toInterval, type SchedulableEvent } from './event.entity';
import type { SchedulingPolicy } from '@shared/domain/scheduling-policy';

/**
 * Pure scheduling rules. No database, no HTTP, no React — which is precisely why
 * these are the rules worth testing exhaustively, and why the same function can back
 * both the server's authoritative check and the client's instant feedback.
 */

export interface ScheduleConflict {
  readonly conflictingEventId: string;
  /** Free minutes between the two bookings; negative when they genuinely overlap. */
  readonly gapMinutes: number;
}

/**
 * Widens a booking by the cleaning buffer on both sides.
 *
 * Expanding the candidate symmetrically and testing plain overlap against unexpanded
 * neighbours is equivalent to extending every booking's end (what the demo did), but
 * states the actual rule directly: a room needs `bufferMinutes` free on either side
 * of a booking, whichever order the bookings fall in.
 */
function withBuffer(interval: MinuteInterval, bufferMinutes: number): MinuteInterval {
  return { start: interval.start - bufferMinutes, end: interval.end + bufferMinutes };
}

/** Free minutes between two intervals; negative if they overlap. */
function gapBetween(a: MinuteInterval, b: MinuteInterval): number {
  return a.start >= b.end ? a.start - b.end : b.start - a.end;
}

/**
 * Finds the first booking that prevents `candidate` from being scheduled.
 *
 * `existing` should already be narrowed to the same room and date; the guards here
 * are a safety net, not the query. Returns `null` when the booking fits.
 */
export function findScheduleConflict(
  candidate: SchedulableEvent,
  existing: readonly SchedulableEvent[],
  policy: SchedulingPolicy,
): ScheduleConflict | null {
  // A cancelled booking claims no room time, so it can never conflict with anything.
  if (!occupiesRoom(candidate)) return null;

  const candidateInterval = toInterval(candidate);
  const buffered = withBuffer(candidateInterval, policy.bufferMinutes);

  for (const other of existing) {
    // Editing a booking must not make it collide with its own former self.
    if (other.id === candidate.id) continue;
    if (other.roomId !== candidate.roomId) continue;
    if (other.date !== candidate.date) continue;
    if (!occupiesRoom(other)) continue;

    const otherInterval = toInterval(other);
    if (intervalsOverlap(buffered, otherInterval)) {
      return {
        conflictingEventId: other.id,
        gapMinutes: gapBetween(candidateInterval, otherInterval),
      };
    }
  }

  return null;
}
