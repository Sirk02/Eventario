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
    '@prisma/client',
    '.prisma/client',
    '@prisma/adapter-mssql',
    'mssql',
    // Pino loads transports in worker threads by path, which bundling would break.
    'pino',
    'pino-pretty',
  ],
  banner: {
    // Some CommonJS dependencies expect these to exist even under ESM.
    js: [
      "import { createRequire as __createRequire } from 'node:module';",
      'const require = __createRequire(import.meta.url);',
    ].join('\n'),
  },
});

console.log('Server bundled to dist/server/main.js');
