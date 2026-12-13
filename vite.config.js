import { defineConfig } from 'vite';

// base relativa: funciona no GitHub Pages (/Sono-em-Dia/) e em qualquer subpasta.
export default defineConfig({
  base: './',
  build: { target: 'es2020', outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 400 },
  server: { port: 5173 },
});
