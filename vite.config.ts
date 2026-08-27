import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

const r = (p: string) => path.resolve(import.meta.dirname, p);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@shared': r('src/shared'),
      '@web': r('src/web'),
    },
  },
  build: {
    outDir: 'dist/web',
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    /**
     * In development the SPA runs on Vite's server and the API on Express. Proxying
     * /api keeps the browser talking to a single origin, so session cookies behave
     * exactly as they will in production, where Express serves both.
     */
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: false,
      },
    },
  },
});
