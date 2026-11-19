import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

export default defineConfig(({ command, isPreview }) => {
  const publicDir = resolve(import.meta.dirname, 'node_modules/.cache/huashen-public', command);
  if (!isPreview) {
    rmSync(publicDir, { recursive: true, force: true });
    for (const name of ['examples', 'icons', 'icon.svg', 'manifest.webmanifest', 'models', 'vision', 'worklets']) {
      cpSync(resolve(import.meta.dirname, '..', name), resolve(publicDir, name), { recursive: true });
    }
  }
  return {
    publicDir, base: './', plugins: [react()],
    server: { allowedHosts: true },
    build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: { three: ['three'], vision: ['@mediapipe/tasks-vision'] } } } }
  };
});
