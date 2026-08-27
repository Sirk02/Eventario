import { describe, expect, it } from 'vitest';
import {
  intervalsOverlap,
  isClockTime,
  isIsoDate,
  minutesSinceMidnight,
  toClockTime,
  toIsoDate,
  todayIso,
} from './time';

describe('isIsoDate', () => {
  it('accepts well-formed dates', () => {
    expect(isIsoDate('2026-03-14')).toBe(true);
    expect(isIsoDate('2024-02-29')).toBe(true); // leap year
  });

  it('rejects malformed or impossible dates', () => {
    for (const bad of ['2026-3-14', '14-03-2026', '2026-02-31', '2026-13-01', '', 'hoy']) {
      expect(isIsoDate(bad), bad).toBe(false);
    }
  });
});

describe('isClockTime', () => {
  it('accepts 24-hour times', () => {
    for (const good of ['00:00', '09:30', '23:59']) expect(isClockTime(good), good).toBe(true);
  });

  it('rejects out-of-range or malformed times', () => {
    for (const bad of ['24:00', '9:30', '12:60', '12', '', '12:5']) {
      expect(isClockTime(bad), bad).toBe(false);
    }
  });
});

describe('todayIso', () => {
  it('uses the local calendar date, not the UTC one', () => {
    // 2026-03-14 21:00 local. Anywhere west of UTC this instant is already the 15th
    // in UTC, which is exactly what the demo's toISOString() approach reported --
    // blanking the operations board every evening during service.
    const evening = new Date(2026, 2, 14, 21, 0, 0);
    expect(todayIso(evening)).toBe('2026-03-14');
  });

  it('is stable just after midnight local time', () => {
    const justAfterMidnight = new Date(2026, 2, 14, 0, 15, 0);
    expect(todayIso(justAfterMidnight)).toBe('2026-03-14');
  });

  it('zero-pads single-digit months and days', () => {
    expect(todayIso(new Date(2026, 0, 5, 12, 0, 0))).toBe('2026-01-05');
  });
});

describe('minutesSinceMidnight', () => {
  it('converts a wall-clock time to minutes', () => {
    expect(minutesSinceMidnight(toClockTime('00:00'))).toBe(0);
    expect(minutesSinceMidnight(toClockTime('20:30'))).toBe(1230);
    expect(minutesSinceMidnight(toClockTime('23:59'))).toBe(1439);
  });
});

describe('intervalsOverlap', () => {
  it('treats touching intervals as non-overlapping', () => {
    expect(intervalsOverlap({ start: 0, end: 60 }, { start: 60, end: 120 })).toBe(false);
  });

  it('detects genuine overlap and containment', () => {
    expect(intervalsOverlap({ start: 0, end: 60 }, { start: 59, end: 120 })).toBe(true);
    expect(intervalsOverlap({ start: 0, end: 600 }, { start: 100, end: 200 })).toBe(true);
  });
});

describe('parsers', () => {
  it('throw on invalid input rather than returning a bad brand', () => {
    expect(() => toIsoDate('nope')).toThrow(TypeError);
    expect(() => toClockTime('25:00')).toThrow(TypeError);
  });
});
