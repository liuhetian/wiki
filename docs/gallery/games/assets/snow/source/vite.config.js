import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // No package.json here, so Vite would put its cache in the shared node_modules; keep it private.
  cacheDir: './tmp/.vite',
  server: {
    port: 5221, host: '0.0.0.0', strictPort: true,
    watch: { ignored: ['**/tmp/**', '**/dist/**'] },
  },
  preview: { port: 5221, host: '0.0.0.0' },
  build: { chunkSizeWarningLimit: 1200 },
});
