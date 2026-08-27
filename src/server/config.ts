import 'dotenv/config';
import { z } from 'zod';

/**
 * Validated process configuration.
 *
 * The service refuses to start on invalid config rather than accepting it and
 * failing at the first request. On an unattended Windows box that difference
 * matters: a service that won't start is visible in the event log immediately,
 * whereas one that starts and 500s looks healthy until someone tries to book.
 */
const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required.')
    .refine((v) => v.startsWith('mysql://'), {
      message: 'DATABASE_URL must be a mysql:// connection string (MariaDB).',
    }),

  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default('0.0.0.0'),

  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(12),
  COOKIE_SECURE: z
    .string()
    .default('false')
    .transform((v) => v.toLowerCase() === 'true'),

  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
    .default('info'),
});

export type AppConfig = Readonly<z.infer<typeof envSchema>> & {
  readonly isProduction: boolean;
};

function loadConfig(): AppConfig {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    // Deliberately not the logger: config is what the logger is built from.
    console.error(`Invalid environment configuration:\n${issues}\n`);
    console.error('Check your .env file against .env.example.');
    process.exit(1);
  }

  return Object.freeze({
    ...parsed.data,
    isProduction: parsed.data.NODE_ENV === 'production',
  });
}

export const config: AppConfig = loadConfig();
