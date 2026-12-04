import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import dataPlugin from './vite-plugins/data.ts';

export default defineConfig({
  plugins: [dataPlugin()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        viewer: resolve(import.meta.dirname, 'viewer.html'),
        report: resolve(import.meta.dirname, 'report.html'),
        verify: resolve(import.meta.dirname, 'verify.html'),
      },
    },
  },
  preview: { port: 4173, strictPort: true },
  server: { port: 5173 },
});
