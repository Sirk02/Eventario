# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install            # required in a fresh clone; node_modules is not committed
npm run db:generate    # generate the Prisma client (needed before typecheck/build)

npm run dev            # Vite on :3000 + Express on :4000, /api proxied to Express
npm run build          # dist/web (Vite) + dist/server/main.js (esbuild bundle)
npm start              # run the built server
npm run lint           # tsc --noEmit for BOTH tsconfig projects
npm test               # vitest run (unit + API, no database needed)
npm run test:watch     # vitest watch
npm run test:db        # integration tests against a REAL SQLite database
npm run backup         # verified, compressed snapshot via VACUUM INTO

npm run db:migrate     # prisma migrate dev (development only)
npm run db:deploy      # prisma migrate deploy (production)
npm run db:seed        # create the three rooms, idempotent
npm run bootstrap:admin # interactive first-admin creation
```

Run a single test file: `npx vitest run src/modules/events/domain/scheduling.test.ts`
Run by name: `npx vitest run -t "cleaning buffer"`

`npm run lint` is the type-check. There is no ESLint config.

## Architecture

Modular monolith. React 19 SPA + Express 5 API in one repo, one process, one origin.
Spanish-language UI throughout (`es-ES`, Salón/Pax/Reservado/Finalizado/Cancelado) —
keep new user-facing strings Spanish.

```
src/
  shared/     # kernel used by BOTH server and web: time primitives, zod contracts,
              # error taxonomy, scheduling policy, unit-of-work interface
  modules/    # server-side feature modules: events, rooms, auth
              #   <module>/domain          pure rules, no I/O
              #   <module>/application     use cases + repository PORTS (interfaces)
              #   <module>/infrastructure  Prisma adapters implementing those ports
              #   <module>/api             Express routers
  server/     # composition root, config, database, middleware, app/main
  web/        # React SPA, feature folders mirroring the server modules
  testing/    # in-memory implementations of every port + test app builder
```

**The dependency rule:** `web` and `modules` may both import `shared`. `web` must
**never** import `@modules/*` or `@server/*` — Vite has no alias for them, so such an
import type-checks but breaks the browser build. If web needs something from a module,
it belongs in `shared`. (This is why `scheduling-policy.ts` lives in `shared/domain`.)

**Two tsconfigs, deliberately.** `tsconfig.server.json` has no DOM lib;
`tsconfig.web.json` has no Node types. Server code that touches `localStorage`, or web
code that touches `process`, fails to compile. `tsconfig.json` only references both.

**Ports and adapters.** Services depend on `EventRepository` / `RoomRepository` /
`UserRepository` / `SessionRepository` interfaces, never on Prisma. `src/server/container.ts`
is the only file that picks concrete implementations. This is what lets the entire HTTP
stack be tested against `src/testing/in-memory-repositories.ts` with no database.

**Two test tiers.** `npm test` runs 69 unit and API tests entirely in memory. Anything depending on real
locking or real constraints belongs in `src/server/concurrency.integration.test.ts`,
run by `npm run test:db` (`RUN_DB_TESTS=1`) against the real SQLite file, because a Map
cannot reproduce a write conflict. No container needed — just `npm run db:deploy`
first.

## The core domain rule

**A room needs a 30-minute cleaning buffer on either side of a booking.** It is defined
once, in `src/shared/domain/scheduling-policy.ts`, and implemented once, in
`src/modules/events/domain/scheduling.ts` (`findScheduleConflict` — pure, no I/O,
exhaustively tested). The demo duplicated this figure in three places; do not
reintroduce a second copy.

`EventService.assertBookable` runs the check inside a transaction. On SQLite that is
sufficient without explicit row locks: there is one writer at a time and a transaction
sees a stable snapshot for its duration, so a second booking cannot commit between our
read and our write. If it tries, SQLite returns `SQLITE_BUSY` and `PrismaUnitOfWork`
retries the whole use case — conflict check included — against the committed state.

**This is why the app must stay single-process.** PM2 cluster mode would break the
guarantee, which is why `ecosystem.config.cjs` pins `instances: 1`.

**On a client/server database the argument does not hold.** PostgreSQL, MySQL and SQL
Server allow genuinely concurrent writers, so the check would need an explicit
`SELECT ... FOR UPDATE` over the room-and-date range. An earlier MariaDB version did
exactly that. Do **not** reach for SERIALIZABLE instead: on InnoDB it promotes every
plain SELECT to a locking read and deadlocks unrelated bookings — measured at eight
failures in ten non-overlapping inserts.

`npm run test:db` proves all of this against a real database.

Cancelled events occupy no room time and are skipped by the check; a cancellation is
never itself blocked.

## Data model notes (SQLite specifics)

The restaurant runs one Express process on one machine with **no database server**.
That is the design goal, not a compromise: nothing to start in the right order, no
config that can point at the wrong data directory, nothing to corrupt on an unclean
shutdown. The database is one file and the backup is a copy of it.

- **No native enums.** `Event.status` and `User.role` are TEXT columns guarded by
  `CHECK` constraints. SQLite cannot `ALTER TABLE ADD CONSTRAINT`, so they are inline
  in the `CREATE TABLE` in `prisma/migrations/*/migration.sql`. Allowed values live in
  `src/shared/contracts/`, and `src/shared/domain/schema-contract.test.ts` parses the
  migration SQL and fails if the two ever disagree — adding a status means changing
  the contract **and** writing a migration.
- **`GLOB`, not `LIKE`,** for the date/time format constraints. SQLite's `LIKE` has no
  character classes; `GLOB` does.
- **Dates and times are fixed-width strings**, `YYYY-MM-DD` and `HH:mm`, not
  timestamps. A booking is a wall-clock fact about a dining room; storing it as an
  instant would make the value depend on the machine's timezone. Fixed width also
  makes lexicographic ordering chronological, which the queries rely on.
- **PRAGMAs are set at boot** in `src/server/database.ts` — WAL, `foreign_keys = ON`
  (SQLite ignores FKs by default), `busy_timeout`, `synchronous = NORMAL`. They are
  per-connection, not stored in the file, so they must be applied on every start.
- **The database path resolves against the project root**, not `process.cwd()`, so
  launching the server from another directory cannot silently create a second empty
  database.

## Conventions

- Path aliases: `@shared/*`, `@modules/*`, `@server/*`, `@web/*`. Defined in
  `tsconfig.base.json`, mirrored in `vite.config.ts` (web only) and `vitest.config.ts`;
  esbuild reads them from `tsconfig.server.json`.
- Validation lives in `src/shared/contracts/*.contract.ts` as zod schemas, used by both
  the Express routes and the React forms. Client-side validation is a convenience; the
  server always re-validates.
- Errors: throw `AppError` with a code from `src/shared/domain/errors.ts`. The terminal
  handler maps code → HTTP status and shape. Never `try/catch` in a route — Express 5
  forwards rejected promises automatically.
- `cn()` from `src/web/shared/ui/cn.ts` for conditional Tailwind classes.
- Tailwind v4 via `@tailwindcss/vite`; no `tailwind.config.js`.

## Print output

The kitchen report is printed every service. `KitchenReport.tsx` relies on Tailwind
`print:` variants and on `print:hidden` for the sidebar and action bar; `src/web/index.css`
sets `@page` margins and forces colour retention. Preserve these when touching layout.

## Security posture

Eventario runs on its **own machine inside the restaurant**, deliberately separate
from the stakeholders' casino server — no shared data, no VPN, no dependency between
sites. It is supervised by **PM2** (`ecosystem.config.cjs`), which mirrors how their
other Node service is run.

LAN-only deployment reached by IP, so **HTTP is unencrypted by design**. Consequences
encoded in the app, which must move together if TLS is ever added:
`COOKIE_SECURE=false`, `hsts: false`, and `upgradeInsecureRequests: null` in the CSP
(helmet enables it by default, and it would make the app unreachable over plain HTTP).

Sessions are opaque random tokens in an httpOnly cookie; only the SHA-256 hash is
stored. Passwords use Node's built-in `scrypt` — chosen over bcrypt/argon2 specifically
because those are native addons needing a C++ toolchain. (`better-sqlite3` is also
native, but ships prebuilt Windows binaries.)

See `DEPLOYMENT.md` for the full posture, including what is deliberately not covered.

## Known dependency advisory

`npm audit` reports 3 highs from `deepmerge-ts` inside `@prisma/config`, a dependency
of the **Prisma CLI** (`prisma`, a devDependency). `@prisma/client` — the package the
running server actually uses — is unaffected.

The CLI *is* installed on the production box, because `db:deploy`, `db:seed` and
`bootstrap:admin` need it and `tsx`. That is fine: the advisory is stack exhaustion
while merging recursive objects when parsing a Prisma config file, so exploiting it
requires already being able to write files on the server. It is not reachable from an
HTTP request and is not in the request path at all.

npm's suggested fix is a downgrade to Prisma 6.12; don't take it. Note also that
Prisma's `latest` dist-tag currently points at an `8.0.0-rc`, which is why `prisma` and
`@prisma/client` are pinned to `^7.10.0`.
