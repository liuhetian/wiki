import { defineConfig } from 'vite';

// Own cacheDir: sub-folders have no package.json, so the default would be the shared node_modules/.vite.
export default defineConfig({
  base: './',
  cacheDir: './tmp/.vite',
  server: {
    port: 5227, host: '0.0.0.0', strictPort: true,
    watch: { ignored: ['**/tmp/**', '**/dist/**'] },
  },
  preview: { port: 5227, host: '0.0.0.0' },
  build: { chunkSizeWarningLimit: 1400 },
});
