import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // No package.json here, so Vite would share node_modules/.vite with the other toys: keep our own.
  cacheDir: './tmp/.vite',
  server: { port: 5225, host: '0.0.0.0', strictPort: true, watch: { ignored: ['**/tmp/**', '**/dist/**'] } },
  preview: { port: 5225, host: '0.0.0.0' },
  build: { chunkSizeWarningLimit: 1500 },
});
