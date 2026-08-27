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
npm run test:db        # integration tests against a REAL database (see below)

npm run db:migrate     # prisma migrate dev   (needs a live MariaDB + shadow-db rights)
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

**Two test tiers.** `npm test` runs 66 unit and API tests entirely in memory. Anything
depending on real locking or real constraints belongs in
`src/server/concurrency.integration.test.ts`, run by `npm run test:db` against a live
MariaDB (`RUN_DB_TESTS=1`), because a Map cannot take a row lock. Spin one up with:

```bash
podman run -d --rm --name eventario-mariadb \
  -e MARIADB_ROOT_PASSWORD=rootpw -e MARIADB_DATABASE=eventario \
  -e MARIADB_USER=eventario_app -e MARIADB_PASSWORD=apppw \
  -p 3306:3306 docker.io/library/mariadb:10.4
```

## The core domain rule

**A room needs a 30-minute cleaning buffer on either side of a booking.** It is defined
once, in `src/shared/domain/scheduling-policy.ts`, and implemented once, in
`src/modules/events/domain/scheduling.ts` (`findScheduleConflict` — pure, no I/O,
exhaustively tested). The demo duplicated this figure in three places; do not
reintroduce a second copy.

`EventService.assertBookable` runs the check inside a transaction whose conflict read
takes `SELECT ... FOR UPDATE` over the one room-and-date range being booked
(`findOccupyingRoomOnDate({ forUpdate: true })`). Booking is read-then-write, so
without that lock two staff members can both read "free" and both insert.

**Do not "fix" this by raising the isolation level.** An earlier version used
SERIALIZABLE, which is correct on SQL Server but pathological on InnoDB: it promotes
every plain SELECT to a locking read taking shared next-key locks, so two transactions
inserting into the same index gap deadlock each other. Measured against MariaDB 10.4 it
failed **eight of ten non-overlapping bookings**. The targeted `FOR UPDATE` over
`IX_Event_roomId_date` is what makes concurrent bookings for different rooms and dates
proceed in parallel. `PrismaUnitOfWork` retries up to three times on a genuine
write conflict (Prisma code `P2034`) as a safety net, not as the mechanism.

`npm run test:db` proves all of this against a real database.

Cancelled events occupy no room time and are skipped by the check; a cancellation is
never itself blocked.

## Data model notes (MariaDB specifics)

The target is the **MariaDB 10.4** instance XAMPP installs on the restaurant's server.
XAMPP labels it "MySQL" everywhere — folder, binary, control panel — but the engine is
MariaDB. Prisma's `mysql` provider and `@prisma/adapter-mariadb` cover both.

- **Native enums.** `Event.status` and `User.role` are real ENUM columns, so no casts
  are needed at the repository boundary. Because those values also exist as string
  unions in `src/shared/contracts` (the browser cannot import Prisma),
  `src/shared/domain/schema-contract-guard.ts` fails compilation if the two ever
  diverge. Adding a status means updating the contract **and** the schema.
- **CHECK constraints** carry the invariants Prisma does not generate: date/time
  format, `endTime > startTime`, and a non-empty reason on a cancellation. MariaDB
  10.2.1+ permits `REGEXP` inside `CHECK`, which is verified working on 10.4.
- **utf8mb4 is mandatory.** Older XAMPP defaults to latin1, which silently corrupts
  "Salón" and "Cumpleaños". The migration sets it per-table; the database itself must
  be created with it.
- **Dates and times are fixed-width strings**, `CHAR(10)` `YYYY-MM-DD` and `CHAR(5)`
  `HH:mm`, not DATE/TIME. A booking is a wall-clock fact about a dining room; storing
  it as an instant would make the value depend on the server's timezone. Fixed width
  means lexicographic ordering is chronological ordering, which the queries rely on.
- **Prisma 7** moved the connection URL out of `schema.prisma` into `prisma.config.ts`
  and requires a driver adapter — see `src/server/database.ts`.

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

The target server is a **casino** back-office machine; the restaurant is a side
business. It also runs XAMPP (Apache on 80/443, MariaDB on 3306) serving the casino's
table-games accounting and a `turnos` app, so Eventario uses port 4000 to stay clear
and is the lowest-priority workload on that box.

**`C:\xampp1` is the live installation**, not `C:\xampp` (a 2024 archive). Eventario
runs under **PM2** alongside the existing `turnos-backend`, not as its own Windows
service — see `ecosystem.config.cjs`. Deliberately single-process `fork` mode:
cluster workers would each open a connection pool against the database the casino
floor depends on, for no benefit at this scale.

LAN-only deployment reached by IP, so **HTTP is unencrypted by design**. Consequences
encoded in the app, which must move together if TLS is ever added:
`COOKIE_SECURE=false`, `hsts: false`, and `upgradeInsecureRequests: null` in the CSP
(helmet enables it by default, and it would make the app unreachable over plain HTTP).

Sessions are opaque random tokens in an httpOnly cookie; only the SHA-256 hash is
stored. Passwords use Node's built-in `scrypt` — chosen over bcrypt/argon2 specifically
because those are native addons needing a C++ toolchain, which the target Windows box
does not have.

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
