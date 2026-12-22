import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  cacheDir: './tmp/.vite', // the shared node_modules/.vite would be overwritten by the other toys
  server: { port: 5224, host: '0.0.0.0', strictPort: true, watch: { ignored: ['**/tmp/**', '**/dist/**'] } },
  preview: { port: 5224, host: '0.0.0.0' },
  build: { chunkSizeWarningLimit: 1200 },
});
