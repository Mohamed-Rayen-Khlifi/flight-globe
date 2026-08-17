import { defineConfig } from 'vite';

export default defineConfig({
  build: { chunkSizeWarningLimit: 1500 },
  optimizeDeps: { exclude: ['maplibre-gl'] },
});
