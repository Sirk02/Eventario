-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(36) NOT NULL,
    `username` VARCHAR(60) NOT NULL,
    `displayName` VARCHAR(120) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `role` ENUM('admin', 'staff') NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `UQ_User_username`(`username`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` VARCHAR(36) NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `userId` VARCHAR(36) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `UQ_Session_tokenHash`(`tokenHash`),
    INDEX `IX_Session_userId`(`userId`),
    INDEX `IX_Session_expiresAt`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rooms` (
    `id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `capacity` INTEGER NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `UQ_Room_name`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `events` (
    `id` VARCHAR(36) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `roomId` VARCHAR(36) NOT NULL,
    `date` CHAR(10) NOT NULL,
    `startTime` CHAR(5) NOT NULL,
    `endTime` CHAR(5) NOT NULL,
    `pax` INTEGER NOT NULL,
    `status` ENUM('Reservado', 'Finalizado', 'Cancelado') NOT NULL,
    `specialNotes` VARCHAR(2000) NOT NULL DEFAULT '',
    `cancelReason` VARCHAR(500) NOT NULL DEFAULT '',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(36) NULL,
    `updatedById` VARCHAR(36) NULL,

    INDEX `IX_Event_roomId_date`(`roomId`, `date`),
    INDEX `IX_Event_date`(`date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `events` ADD CONSTRAINT `events_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `rooms`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `events` ADD CONSTRAINT `events_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `events` ADD CONSTRAINT `events_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Data invariants Prisma does not generate.
--
-- These are properties of the data itself rather than policy that might change,
-- so they belong in the database: a stray script, a manual phpMyAdmin edit, or a
-- future bug cannot leave the table in a state the application considers impossible.
-- Verified against MariaDB 10.4 (REGEXP is permitted inside CHECK there).
-- ---------------------------------------------------------------------------

-- Wall-clock shape. The scheduling queries compare these strings lexicographically,
-- which is only equivalent to chronological order while the format holds.
ALTER TABLE `events` ADD CONSTRAINT `CK_Event_date_format`
    CHECK (`date` REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');

ALTER TABLE `events` ADD CONSTRAINT `CK_Event_startTime_format`
    CHECK (`startTime` REGEXP '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE `events` ADD CONSTRAINT `CK_Event_endTime_format`
    CHECK (`endTime` REGEXP '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- A booking must end after it starts.
ALTER TABLE `events` ADD CONSTRAINT `CK_Event_end_after_start`
    CHECK (`endTime` > `startTime`);

-- A cancelled booking must record why. The demo enforced this in the form only, so
-- any write bypassing the form could leave a cancellation unexplained.
ALTER TABLE `events` ADD CONSTRAINT `CK_Event_cancel_reason`
    CHECK (`status` <> 'Cancelado' OR CHAR_LENGTH(TRIM(`cancelReason`)) > 0);

ALTER TABLE `events` ADD CONSTRAINT `CK_Event_pax_positive` CHECK (`pax` > 0);
ALTER TABLE `rooms`  ADD CONSTRAINT `CK_Room_capacity_positive` CHECK (`capacity` > 0);
