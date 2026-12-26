import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Chemins relatifs : le site marche quel que soit le nom du repo ou le domaine.
export default defineConfig({
  base: './',
  resolve: { alias: { '@shared': fileURLToPath(new URL('./shared/src', import.meta.url)) } },
  build: { chunkSizeWarningLimit: 900 },
});
