import { defineConfig } from 'vite';

// GitHub Pages project page: https://lolosposaro.github.io/hace-tu-parrilla/
export default defineConfig({
  base: '/hace-tu-parrilla/',
  test: { environment: 'node' },
} as any);
