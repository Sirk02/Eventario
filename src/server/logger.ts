import { pino } from 'pino';
import { config } from './config';

/**
 * Structured logging. In production this writes newline-delimited JSON, which the
 * Windows Service wrapper captures to a rotating file; in development it is
 * pretty-printed for readability.
 */
export const logger = pino({
  level: config.LOG_LEVEL,
  // Never let a password or session token reach the log, whatever a caller passes.
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'password',
      '*.password',
      'newPassword',
      '*.newPassword',
      'currentPassword',
      '*.currentPassword',
      'passwordHash',
      '*.passwordHash',
      'token',
      '*.token',
    ],
    censor: '[redacted]',
  },
  ...(config.isProduction
    ? {}
    : { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } } }),
});
