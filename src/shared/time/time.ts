/**
 * Time primitives for the scheduling domain.
 *
 * Events are stored as a calendar date plus wall-clock start/end times, never as
 * absolute instants. A booking at 20:00 on the 14th is 20:00 in the restaurant's
 * dining room regardless of the server's timezone, so converting to UTC would be
 * actively wrong: it makes the stored value depend on where the process runs.
 */

/** A calendar date in `YYYY-MM-DD`, interpreted in the restaurant's local timezone. */
export type IsoDate = string & { readonly __brand: 'IsoDate' };

/** A wall-clock time of day in 24h `HH:mm`. */
export type ClockTime = string & { readonly __brand: 'ClockTime' };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isIsoDate(value: string): value is IsoDate {
  if (!ISO_DATE_RE.test(value)) return false;
  // Reject impossible calendar dates that still match the shape, e.g. 2026-02-31.
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

export function isClockTime(value: string): value is ClockTime {
  return CLOCK_TIME_RE.test(value);
}

export function toIsoDate(value: string): IsoDate {
  if (!isIsoDate(value)) throw new TypeError(`Not a valid YYYY-MM-DD date: ${value}`);
  return value;
}

export function toClockTime(value: string): ClockTime {
  if (!isClockTime(value)) throw new TypeError(`Not a valid HH:mm time: ${value}`);
  return value;
}

/**
 * Today's date in the *local* timezone.
 *
 * The previous implementation used `new Date().toISOString().split('T')[0]`, which
 * yields the UTC date. West of UTC that rolls over early — in Mexico City (UTC-6)
 * every evening after 18:00 local reports tomorrow's date, so the operations board
 * would blank out mid-service. Formatting from local components avoids that.
 */
export function todayIso(now: Date = new Date()): IsoDate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}` as IsoDate;
}

/** Minutes elapsed since midnight. `"20:30"` -> `1230`. */
export function minutesSinceMidnight(time: ClockTime): number {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

/** Half-open interval `[start, end)` of minutes within one day. */
export interface MinuteInterval {
  readonly start: number;
  readonly end: number;
}

/**
 * Half-open overlap test: two bookings that merely touch (one ends exactly when
 * the next begins) do NOT overlap. The cleaning buffer, not this function, is what
 * keeps back-to-back bookings apart.
 */
export function intervalsOverlap(a: MinuteInterval, b: MinuteInterval): boolean {
  return a.start < b.end && b.start < a.end;
}
