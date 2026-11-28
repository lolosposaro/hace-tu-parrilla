import { defineConfig } from 'vitest/config';

// GitHub Pages project page: https://lolosposaro.github.io/hace-tu-parrilla/
export default defineConfig({
  // PR previews build under /hace-tu-parrilla/pr-preview/pr-N/
  base: process.env.VITE_BASE ?? '/hace-tu-parrilla/',
  test: { environment: 'node' },
});
