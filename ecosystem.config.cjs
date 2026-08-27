/**
 * PM2 process definition for Eventario.
 *
 * PM2 rather than a Windows service because this server already runs PM2 for
 * turnos-backend. One supervisor to learn, one place to look when something is down,
 * one `pm2 list` that shows everything.
 *
 *   pm2 start ecosystem.config.cjs
 *   pm2 save          # so the startup task restores it after a reboot
 *   pm2 logs eventario
 */
module.exports = {
  apps: [
    {
      name: 'eventario',
      script: 'dist/server/main.js',
      cwd: 'C:\\Apps\\Eventario',

      /**
       * Single process, deliberately.
       *
       * Cluster mode would fork N workers, each opening its own MariaDB connection
       * pool, multiplying connections against a database that also serves the casino
       * floor. A restaurant booking system for a handful of staff is nowhere near a
       * single process's capacity, and more concurrent writers would only increase
       * lock contention on the booking transaction.
       */
      exec_mode: 'fork',
      instances: 1,

      autorestart: true,

      /**
       * Crash-loop protection. turnos-backend accumulated 6,662 restarts hammering a
       * database that was down; without a backoff, a failed dependency turns into
       * thousands of pointless restarts and a log file nobody can read.
       *
       * Delay grows exponentially from 1s, and if the process cannot stay up for 30s
       * it gives up after 10 attempts rather than spinning forever. A stopped service
       * that says why is more useful than one thrashing invisibly.
       */
      exp_backoff_restart_delay: 1000,
      min_uptime: '30s',
      max_restarts: 10,

      /**
       * Matches the 10s graceful-shutdown timeout in src/server/main.ts, so in-flight
       * bookings finish and the connection pool closes before the process is killed.
       */
      kill_timeout: 12000,

      max_memory_restart: '400M',
      watch: false,

      env: {
        NODE_ENV: 'production',
      },

      // Timestamped logs; PM2 keeps them under ~/.pm2/logs by default.
      time: true,
      error_file: 'C:\\Apps\\Eventario\\logs\\eventario-error.log',
      out_file: 'C:\\Apps\\Eventario\\logs\\eventario-out.log',
      merge_logs: true,
    },
  ],
};
