import { defineConfig } from 'vite';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  server: { strictPort: true, proxy: { '/api': 'http://127.0.0.1:4000' } },
});
