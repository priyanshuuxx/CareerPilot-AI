import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
  esbuild: { jsx: 'automatic' },
  server: { strictPort: true, proxy: { '/api': 'http://127.0.0.1:4000' } },
});
