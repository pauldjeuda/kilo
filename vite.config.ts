/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const chemin = (p: string) => new URL(`./node_modules/${p}`, import.meta.url).pathname;
export default defineConfig({
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // Ionic et l'application doivent partager le même react-router pendant les tests
  resolve: process.env.VITEST ? { alias: [{ find: /^react-router$/, replacement: chemin('react-router/dist/development/index.mjs') }, { find: /^react-router-dom$/, replacement: chemin('react-router-dom/dist/index.mjs') }] } : {},
  test: { server: { deps: { inline: [/@ionic/, /react-router/] } }, environment: 'jsdom', globals: true, setupFiles: ['./src/tests/avant.ts'], include: ['src/**/*.test.{ts,tsx}', 'partage/**/*.test.ts'] },
});
