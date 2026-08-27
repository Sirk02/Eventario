import { PrismaMssql } from '@prisma/adapter-mssql';
import { Prisma, PrismaClient } from '@prisma/client';
import { config } from './config';
import { logger } from './logger';

/**
 * The single Prisma client for the process.
 *
 * Prisma 7 requires an explicit driver adapter. `PrismaMssql` owns a connection
 * pool over the `mssql` (tedious) driver — one pool for the whole app, which is why
 * this module must never be imported more than once at runtime.
 */
const adapter = new PrismaMssql(config.DATABASE_URL, {
  onPoolError: (err) => logger.error({ err }, 'SQL Server pool error'),
  onConnectionError: (err) => logger.error({ err }, 'SQL Server connection error'),
});

export const prisma = new PrismaClient({ adapter });

/** Proves the database is reachable. Called at boot so a bad DSN fails loudly. */
export async function assertDatabaseReachable(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

/**
 * The Prisma surface a repository is allowed to touch — Prisma's own transaction
 * client type, so the base client and a transaction handle are interchangeable.
 *
 * Accepting this instead of `PrismaClient` lets every repository method run inside a
 * caller's transaction without knowing whether it is in one, which is what makes the
 * transactional overbooking check possible without leaking transaction handling into
 * the domain layer.
 */
export type PrismaTransactionClient = Prisma.TransactionClient;
