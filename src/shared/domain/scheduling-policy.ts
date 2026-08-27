/**
 * House rules for scheduling. This is the ONE place the cleaning buffer is defined.
 *
 * In the original demo the 30-minute figure was written three times — in the modal's
 * validation, in the timeline's buffer strip, and as literal text in the settings
 * screen. Changing the house rule meant finding all three and hoping none was missed.
 */
export interface SchedulingPolicy {
  /** Minutes a room must stay free between two bookings, for teardown and cleaning. */
  readonly bufferMinutes: number;
  /** Whether a booking may exceed its room's stated capacity. */
  readonly enforceRoomCapacity: boolean;
}

export const DEFAULT_SCHEDULING_POLICY: SchedulingPolicy = {
  bufferMinutes: 30,
  enforceRoomCapacity: true,
};
