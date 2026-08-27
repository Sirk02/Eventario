import { defineConfig } from 'vitest/config';
import path from 'node:path';

const r = (p: string) => path.resolve(import.meta.dirname, p);

export default defineConfig({
  resolve: {
    alias: {
      '@shared': r('src/shared'),
      '@modules': r('src/modules'),
      '@server': r('src/server'),
      '@web': r('src/web'),
    },
  },
  test: {
    environment: 'node',
    // Keep request logging out of the test output; failures are what matters here.
    env: { LOG_LEVEL: 'silent', NODE_ENV: 'test' },
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    restoreMocks: true,
  },
});
