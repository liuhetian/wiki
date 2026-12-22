import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  cacheDir: './tmp/.vite', // the shared node_modules/.vite would be fought over by eight servers
  server: { port: 5222, host: '0.0.0.0', strictPort: true, watch: { ignored: ['**/tmp/**', '**/dist/**'] } },
  preview: { port: 5222, host: '0.0.0.0' },
  build: { chunkSizeWarningLimit: 1200 },
});
