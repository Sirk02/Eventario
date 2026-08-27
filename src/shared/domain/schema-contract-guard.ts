/**
 * Compile-time proof that the database schema and the shared contracts agree.
 *
 * `Event.status` and `User.role` exist twice by necessity: as enums in
 * schema.prisma, and as string unions in src/shared/contracts, because the browser
 * bundle cannot import Prisma. Two declarations of the same truth will drift — someone
 * adds a fourth booking status to the schema, ships the migration, and the UI silently
 * never renders it.
 *
 * These aliases make that drift a compilation failure rather than a runtime surprise.
 * They are types only and vanish at build time.
 */
import type { $Enums } from '@prisma/client';
import type { EventStatus } from '@shared/contracts/event.contract';
import type { UserRole } from '@shared/contracts/auth.contract';

/** Resolves to `true` only when the two unions contain exactly the same members. */
type Identical<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;

/**
 * If either assignment stops compiling, the schema and the contract have diverged.
 * Reconcile them rather than widening these types.
 */
export const eventStatusMatchesSchema: Identical<EventStatus, $Enums.EventStatus> = true;
export const userRoleMatchesSchema: Identical<UserRole, $Enums.UserRole> = true;
