import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

const hmr = process.env.DISABLE_HMR !== 'true';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    fs: {
      allow: [import.meta.dirname, path.resolve(import.meta.dirname, '../node_modules')],
    },
    hmr,
    watch: hmr ? {} : null,
  },
});
