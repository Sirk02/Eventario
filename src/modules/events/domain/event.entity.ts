import type { EventStatus } from '@shared/contracts/event.contract';
import type { ClockTime, IsoDate, MinuteInterval } from '@shared/time/time';
import { minutesSinceMidnight } from '@shared/time/time';

/** An event as the domain understands it, independent of storage or transport. */
export interface RestaurantEvent {
  readonly id: string;
  readonly title: string;
  readonly roomId: string;
  readonly date: IsoDate;
  readonly startTime: ClockTime;
  readonly endTime: ClockTime;
  readonly pax: number;
  readonly status: EventStatus;
  readonly specialNotes: string;
  readonly cancelReason: string;
}

/** The subset needed to decide whether a booking fits. */
export type SchedulableEvent = Pick<
  RestaurantEvent,
  'id' | 'roomId' | 'date' | 'startTime' | 'endTime' | 'status'
>;

/**
 * A cancelled booking releases its room immediately — it occupies no time and needs
 * no cleaning turnaround.
 */
export function occupiesRoom(event: Pick<RestaurantEvent, 'status'>): boolean {
  return event.status !== 'Cancelado';
}

export function toInterval(event: Pick<RestaurantEvent, 'startTime' | 'endTime'>): MinuteInterval {
  return {
    start: minutesSinceMidnight(event.startTime),
    end: minutesSinceMidnight(event.endTime),
  };
}
