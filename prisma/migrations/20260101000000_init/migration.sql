
BEGIN TRY

BEGIN TRAN;

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'dbo') EXEC sp_executesql N'CREATE SCHEMA [dbo];';

-- CreateTable
CREATE TABLE [dbo].[Users] (
    [id] NVARCHAR(36) NOT NULL,
    [username] NVARCHAR(60) NOT NULL,
    [displayName] NVARCHAR(120) NOT NULL,
    [passwordHash] NVARCHAR(255) NOT NULL,
    [role] NVARCHAR(20) NOT NULL,
    [active] BIT NOT NULL CONSTRAINT [Users_active_df] DEFAULT 1,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Users_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Users_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [UQ_User_username] UNIQUE NONCLUSTERED ([username])
);

-- CreateTable
CREATE TABLE [dbo].[Sessions] (
    [id] NVARCHAR(36) NOT NULL,
    [tokenHash] NVARCHAR(64) NOT NULL,
    [userId] NVARCHAR(36) NOT NULL,
    [expiresAt] DATETIME2 NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Sessions_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Sessions_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [UQ_Session_tokenHash] UNIQUE NONCLUSTERED ([tokenHash])
);

-- CreateTable
CREATE TABLE [dbo].[Rooms] (
    [id] NVARCHAR(36) NOT NULL,
    [name] NVARCHAR(80) NOT NULL,
    [capacity] INT NOT NULL,
    [active] BIT NOT NULL CONSTRAINT [Rooms_active_df] DEFAULT 1,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Rooms_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Rooms_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [UQ_Room_name] UNIQUE NONCLUSTERED ([name])
);

-- CreateTable
CREATE TABLE [dbo].[Events] (
    [id] NVARCHAR(36) NOT NULL,
    [title] NVARCHAR(120) NOT NULL,
    [roomId] NVARCHAR(36) NOT NULL,
    [date] CHAR(10) NOT NULL,
    [startTime] CHAR(5) NOT NULL,
    [endTime] CHAR(5) NOT NULL,
    [pax] INT NOT NULL,
    [status] NVARCHAR(20) NOT NULL,
    [specialNotes] NVARCHAR(2000) NOT NULL CONSTRAINT [Events_specialNotes_df] DEFAULT '',
    [cancelReason] NVARCHAR(500) NOT NULL CONSTRAINT [Events_cancelReason_df] DEFAULT '',
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Events_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    [createdById] NVARCHAR(36),
    [updatedById] NVARCHAR(36),
    CONSTRAINT [Events_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [IX_Session_userId] ON [dbo].[Sessions]([userId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [IX_Session_expiresAt] ON [dbo].[Sessions]([expiresAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [IX_Event_roomId_date] ON [dbo].[Events]([roomId], [date]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [IX_Event_date] ON [dbo].[Events]([date]);

-- AddForeignKey
ALTER TABLE [dbo].[Sessions] ADD CONSTRAINT [Sessions_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[Users]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[Events] ADD CONSTRAINT [Events_roomId_fkey] FOREIGN KEY ([roomId]) REFERENCES [dbo].[Rooms]([id]) ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[Events] ADD CONSTRAINT [Events_createdById_fkey] FOREIGN KEY ([createdById]) REFERENCES [dbo].[Users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Events] ADD CONSTRAINT [Events_updatedById_fkey] FOREIGN KEY ([updatedById]) REFERENCES [dbo].[Users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ---------------------------------------------------------------------------
-- Value constraints standing in for enums.
--
-- SQL Server has no ENUM type, so Prisma models these columns as plain strings.
-- Without these constraints the database would happily accept status = 'Borrado'
-- and the mismatch would only surface as a UI bug weeks later. The allowed values
-- must stay in sync with src/shared/contracts/event.contract.ts and auth.contract.ts.
-- ---------------------------------------------------------------------------

ALTER TABLE [dbo].[Events] ADD CONSTRAINT [CK_Event_status]
    CHECK ([status] IN (N'Reservado', N'Finalizado', N'Cancelado'));

ALTER TABLE [dbo].[Users] ADD CONSTRAINT [CK_User_role]
    CHECK ([role] IN (N'admin', N'staff'));

-- Shape guards for the wall-clock columns. These are cheap and prevent a stray
-- write (a script, a manual SSMS edit) from corrupting the ordering that the
-- scheduling queries depend on -- times are compared lexicographically, which is
-- only equivalent to chronological order while the HH:mm shape holds.
ALTER TABLE [dbo].[Events] ADD CONSTRAINT [CK_Event_date_format]
    CHECK ([date] LIKE '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]');

ALTER TABLE [dbo].[Events] ADD CONSTRAINT [CK_Event_startTime_format]
    CHECK ([startTime] LIKE '[0-2][0-9]:[0-5][0-9]');

ALTER TABLE [dbo].[Events] ADD CONSTRAINT [CK_Event_endTime_format]
    CHECK ([endTime] LIKE '[0-2][0-9]:[0-5][0-9]');

-- A booking must end after it starts. Enforced here as well as in the domain layer
-- because this one is an invariant of the data itself, not a policy that might change.
ALTER TABLE [dbo].[Events] ADD CONSTRAINT [CK_Event_end_after_start]
    CHECK ([endTime] > [startTime]);

-- A cancelled booking must record why. The demo required this in the form only,
-- so any write that bypassed the form could leave a cancellation unexplained.
ALTER TABLE [dbo].[Events] ADD CONSTRAINT [CK_Event_cancel_reason]
    CHECK ([status] <> N'Cancelado' OR LEN(LTRIM(RTRIM([cancelReason]))) > 0);

ALTER TABLE [dbo].[Events] ADD CONSTRAINT [CK_Event_pax_positive] CHECK ([pax] > 0);
ALTER TABLE [dbo].[Rooms] ADD CONSTRAINT [CK_Room_capacity_positive] CHECK ([capacity] > 0);

COMMIT TRAN;


END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

