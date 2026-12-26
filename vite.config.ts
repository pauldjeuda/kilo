/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const chemin = (p: string) => new URL(`./node_modules/${p}`, import.meta.url).pathname;
export default defineConfig({
  plugins: [react()],
  // faux service de connexion : seulement pour les essais. Le texte fixe permet d'enlever ce code des versions publiées.
  define: { 'import.meta.env.VITE_IDENTITE': JSON.stringify(process.env.VITEST ? 'essai' : process.env.VITE_IDENTITE ?? '') },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // Ionic et l'application doivent partager le même react-router pendant les tests
  resolve: process.env.VITEST ? { alias: [{ find: /^react-router$/, replacement: chemin('react-router/dist/development/index.mjs') }, { find: /^react-router-dom$/, replacement: chemin('react-router-dom/dist/index.mjs') }] } : {},
  test: { env: { VITE_ADMIN_EMPREINTE: '6afdc0a9323b29a6e64801e4eb0ee6c8e123619e5814b328affa98b80a506385' }, server: { deps: { inline: [/@ionic/, /react-router/] } }, environment: 'jsdom', globals: true, setupFiles: ['./src/tests/avant.ts'], include: ['src/**/*.test.{ts,tsx}', 'partage/**/*.test.ts'] },
});
