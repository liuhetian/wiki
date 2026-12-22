import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  cacheDir: './tmp/.vite',
  server: { port: 5223, host: '0.0.0.0', strictPort: true, watch: { ignored: ['**/tmp/**', '**/dist/**'] } },
  preview: { port: 5223, host: '0.0.0.0' },
  build: { chunkSizeWarningLimit: 1200 },
});
