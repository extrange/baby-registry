import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** GitHub Pages serves 404.html for direct /r/:slug links; give it the SPA shell. */
function spaFallback() {
  return {
    name: 'spa-fallback',
    closeBundle() {
      const dist = path.resolve(__dirname, 'dist');
      fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'));
    }
  };
}

export default defineConfig({
  // Multi-tenant routes live at /r/:slug and /r/:slug/admin, so assets must be
  // resolved from the site root. For a GitHub Pages project subpath, set
  // VITE_BASE_PATH=/repo-name/ at build time.
  base: globalThis.process?.env?.VITE_BASE_PATH || '/',
  plugins: [react(), spaFallback()], // automatic JSX runtime — components no longer need `import React`
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:3000', changeOrigin: true }
    }
  },
  build: { outDir: 'dist', emptyOutDir: true }
});
