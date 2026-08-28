import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EVENT_STATUSES } from '@shared/contracts/event.contract';
import { USER_ROLES } from '@shared/contracts/auth.contract';

/**
 * Keeps the database's CHECK constraints and the shared contracts in agreement.
 *
 * These values exist in two places by necessity: as TypeScript unions the browser can
 * import, and as SQL the database enforces. Under MariaDB this was a compile-time
 * check against Prisma's generated enums, but SQLite has no enum type, so the SQL is
 * the only other source of truth — and nothing about TypeScript notices when it
 * drifts.
 *
 * Without this test, adding a fourth booking status would compile, pass every other
 * test, deploy, and then fail at runtime the first time someone selected it, with the
 * database rejecting the write.
 */
function readMigrationSql(): string {
  const dir = path.resolve(import.meta.dirname, '../../../prisma/migrations');
  const migrations = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  return migrations
    .map((m) => readFileSync(path.join(dir, m, 'migration.sql'), 'utf8'))
    .join('\n');
}

/** Pulls the quoted values out of `CHECK ("col" IN ('a', 'b'))`. */
function valuesInCheckConstraint(sql: string, constraintName: string): string[] {
  const pattern = new RegExp(
    `CONSTRAINT\\s+"${constraintName}"\\s*\\n?\\s*CHECK\\s*\\([^)]*IN\\s*\\(([^)]*)\\)`,
    'i',
  );
  const match = pattern.exec(sql);
  if (!match?.[1]) {
    throw new Error(`Could not find an IN-list for constraint ${constraintName}`);
  }
  return [...match[1].matchAll(/'([^']*)'/g)].map((m) => m[1]!);
}

describe('database constraints match the shared contracts', () => {
  const sql = readMigrationSql();

  it('CK_Event_status allows exactly the statuses the contract declares', () => {
    const allowed = valuesInCheckConstraint(sql, 'CK_Event_status');
    expect([...allowed].sort()).toEqual([...EVENT_STATUSES].sort());
  });

  it('CK_User_role allows exactly the roles the contract declares', () => {
    const allowed = valuesInCheckConstraint(sql, 'CK_User_role');
    expect([...allowed].sort()).toEqual([...USER_ROLES].sort());
  });

  it('keeps the invariants that the application also enforces', () => {
    // Each of these is checked in the domain layer too. They live in the database
    // as well because they are properties of the data, not policy that might change:
    // a row violating them is corrupt regardless of which code wrote it.
    for (const constraint of [
      'CK_Event_end_after_start',
      'CK_Event_cancel_reason',
      'CK_Event_date_format',
      'CK_Event_startTime_format',
      'CK_Event_endTime_format',
      'CK_Event_pax_positive',
      'CK_Room_capacity_positive',
    ]) {
      expect(sql, `missing constraint ${constraint}`).toContain(constraint);
    }
  });
});
