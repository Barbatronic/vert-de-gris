import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Chemins relatifs : le site marche quel que soit le nom du repo ou le domaine.
export default defineConfig({
  base: './',
  resolve: { alias: { '@shared': fileURLToPath(new URL('./shared/src', import.meta.url)) } },
  define: { __VERSION__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local') },
  build: { chunkSizeWarningLimit: 900 },
});
