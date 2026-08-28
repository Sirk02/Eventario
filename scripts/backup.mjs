/**
 * Backs up the Eventario SQLite database.
 *
 * Run with:  node scripts/backup.mjs [--offsite "D:\\ruta\\o\\\\\\NAS\\share"]
 *
 * Uses SQLite's `VACUUM INTO`, which writes a consistent snapshot **while the
 * application keeps running** — no downtime, no torn file. Copying the .db with the
 * server live would risk capturing it mid-write, along with a separate -wal file that
 * a naive copy would miss.
 *
 * Every snapshot is verified with PRAGMA integrity_check before anything is pruned,
 * and the script exits non-zero on failure so Task Scheduler shows a red result
 * instead of silently reporting success.
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { copyFile, unlink } from 'node:fs/promises';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import 'dotenv/config';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
}

const RETENTION_DAYS = Number(arg('retention') ?? 30);
const offsitePath = arg('offsite');

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) {
  console.error('DATABASE_URL is not set. Is .env present?');
  process.exit(1);
}

const dbFile = (() => {
  const raw = rawUrl.replace(/^file:/, '');
  return path.isAbsolute(raw) ? raw : path.resolve(projectRoot, raw);
})();

if (!existsSync(dbFile)) {
  console.error(`Database file not found: ${dbFile}`);
  process.exit(1);
}

const backupDir = arg('out') ?? path.join(projectRoot, 'backups');
mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const snapshot = path.join(backupDir, `eventario-${stamp}.db`);
const archive = `${snapshot}.gz`;

let failed = false;

try {
  console.log(`Source:   ${dbFile}`);

  // --- Consistent snapshot, taken live ---------------------------------------
  const source = new Database(dbFile, { readonly: true });
  source.exec(`VACUUM INTO '${snapshot.replace(/'/g, "''")}'`);
  source.close();
  console.log(`Snapshot: ${snapshot} (${(statSync(snapshot).size / 1024 / 1024).toFixed(2)} MB)`);

  // --- Verify before trusting it ----------------------------------------------
  const check = new Database(snapshot, { readonly: true });
  const integrity = check.pragma('integrity_check', { simple: true });
  const events = check.prepare('SELECT COUNT(*) AS c FROM events').get().c;
  const rooms = check.prepare('SELECT COUNT(*) AS c FROM rooms').get().c;
  const users = check.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  check.close();

  if (integrity !== 'ok') throw new Error(`integrity_check returned: ${integrity}`);
  console.log(`Verified: ok  (${events} eventos, ${rooms} salones, ${users} usuarios)`);

  // --- Compress ---------------------------------------------------------------
  await pipeline(createReadStream(snapshot), createGzip({ level: 9 }), createWriteStream(archive));
  await unlink(snapshot);
  console.log(`Archive:  ${archive} (${(statSync(archive).size / 1024).toFixed(0)} KB)`);

  // --- Off-machine copy -------------------------------------------------------
  if (offsitePath) {
    mkdirSync(offsitePath, { recursive: true });
    await copyFile(archive, path.join(offsitePath, path.basename(archive)));
    console.log(`Copied off-site to ${offsitePath}`);
  } else {
    console.warn('WARNING: no --offsite given. This backup exists only on this machine,');
    console.warn('         which does not protect against that disk failing.');
  }
} catch (err) {
  failed = true;
  console.error(`BACKUP FAILED: ${err instanceof Error ? err.message : String(err)}`);
  rmSync(snapshot, { force: true });
}

// Prune only after a clean run, so a streak of failures never erodes the history.
if (!failed) {
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  for (const name of readdirSync(backupDir)) {
    if (!/^eventario-.*\.db\.gz$/.test(name)) continue;
    const full = path.join(backupDir, name);
    if (statSync(full).mtimeMs < cutoff) {
      rmSync(full);
      console.log(`Pruned old backup: ${name}`);
    }
  }
  console.log(`Done. Retention: ${RETENTION_DAYS} days.`);
}

process.exit(failed ? 1 : 0);
