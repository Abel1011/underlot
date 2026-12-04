import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import dataPlugin from './vite-plugins/data';

export default defineConfig({
  plugins: [dataPlugin()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        viewer: resolve(__dirname, 'viewer.html'),
        report: resolve(__dirname, 'report.html'),
        verify: resolve(__dirname, 'verify.html'),
      },
    },
  },
  preview: { port: 4173, strictPort: true },
  server: { port: 5173 },
});
