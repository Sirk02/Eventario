import { build } from 'esbuild';
import { rm } from 'node:fs/promises';

/**
 * Bundles the server into a single file.
 *
 * One artefact is far easier to deploy onto a Windows box than a tree of compiled
 * modules, and it means the service wrapper points at exactly one path that never
 * changes. Prisma stays external: its client loads native query-engine binaries at
 * runtime that a bundler cannot inline.
 */
await rm('dist/server', { recursive: true, force: true });

await build({
  entryPoints: ['src/server/main.ts'],
  // Resolves the @shared / @modules / @server path aliases from one source of truth,
  // so the bundler and the type checker can never disagree about where a module is.
  tsconfig: 'tsconfig.server.json',
  outfile: 'dist/server/main.js',
  platform: 'node',
  target: 'node20',
  format: 'esm',
  bundle: true,
  minify: false, // Readable stack traces matter more than bytes on a LAN server.
  sourcemap: true,
  logLevel: 'info',
  external: [
    // Prisma's client loads generated code and native binaries at runtime.
    '@prisma/client',
    '.prisma/client',
    '@prisma/adapter-better-sqlite3',
    // A native addon: its loader resolves the .node binary by path at require time,
    // which no bundler can inline.
    'better-sqlite3',
    // Pino loads transports in worker threads by path, which bundling would break.
    'pino',
    'pino-pretty',
  ],
  banner: {
    // CommonJS dependencies bundled into an ESM output still expect the CJS globals.
    // Without these, anything doing a `__filename` comparison throws at load time.
    js: [
      "import { createRequire as __createRequire } from 'node:module';",
      "import { fileURLToPath as __fileURLToPath } from 'node:url';",
      "import { dirname as __pathDirname } from 'node:path';",
      'const require = __createRequire(import.meta.url);',
      'const __filename = __fileURLToPath(import.meta.url);',
      'const __dirname = __pathDirname(__filename);',
    ].join('\n'),
  },
});

console.log('Server bundled to dist/server/main.js');
