import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // the shared node_modules/.vite would be fought over by eight dev servers
  cacheDir: './tmp/.vite',
  server: { port: 5226, host: '0.0.0.0', strictPort: true, watch: { ignored: ['**/tmp/**', '**/dist/**'] } },
  preview: { port: 5226, host: '0.0.0.0' },
  build: { chunkSizeWarningLimit: 1200 },
});
