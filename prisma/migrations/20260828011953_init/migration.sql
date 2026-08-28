-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    -- SQLite has no enum type; this keeps `role` to values the app understands.
    CONSTRAINT "CK_User_role" CHECK ("role" IN ('admin', 'staff'))
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CK_Room_capacity_positive" CHECK ("capacity" > 0)
);

-- CreateTable
CREATE TABLE "events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "pax" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "specialNotes" TEXT NOT NULL DEFAULT '',
    "cancelReason" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,
    CONSTRAINT "events_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "events_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "events_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    -- Allowed values must match EVENT_STATUSES in
    -- src/shared/contracts/event.contract.ts; schema-contract.test.ts enforces it.
    CONSTRAINT "CK_Event_status"
        CHECK ("status" IN ('Reservado', 'Finalizado', 'Cancelado')),

    -- Wall-clock shape. The scheduling queries compare these strings
    -- lexicographically, which only equals chronological order while the format
    -- holds. SQLite's GLOB supports character classes; LIKE does not.
    CONSTRAINT "CK_Event_date_format"
        CHECK ("date" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    CONSTRAINT "CK_Event_startTime_format"
        CHECK ("startTime" GLOB '[0-2][0-9]:[0-5][0-9]'),
    CONSTRAINT "CK_Event_endTime_format"
        CHECK ("endTime" GLOB '[0-2][0-9]:[0-5][0-9]'),

    -- A booking must end after it starts.
    CONSTRAINT "CK_Event_end_after_start" CHECK ("endTime" > "startTime"),

    -- A cancelled booking must record why. The demo enforced this in the form only,
    -- so any write bypassing the form could leave a cancellation unexplained.
    CONSTRAINT "CK_Event_cancel_reason"
        CHECK ("status" <> 'Cancelado' OR LENGTH(TRIM("cancelReason")) > 0),

    CONSTRAINT "CK_Event_pax_positive" CHECK ("pax" > 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "UQ_User_username" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "UQ_Session_tokenHash" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "IX_Session_userId" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "IX_Session_expiresAt" ON "sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "UQ_Room_name" ON "rooms"("name");

-- CreateIndex
CREATE INDEX "IX_Event_roomId_date" ON "events"("roomId", "date");

-- CreateIndex
CREATE INDEX "IX_Event_date" ON "events"("date");
