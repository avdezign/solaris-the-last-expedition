import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'path';

export default defineConfig(({ mode }) => {
  const isSingleFile = mode === 'singlefile';
  return {
    base: './',
    plugins: isSingleFile ? [viteSingleFile()] : [],
    build: {
      outDir: isSingleFile ? 'BUILDS/HTML' : 'dist',
      emptyOutDir: false,
      assetsInlineLimit: 100000000,
      cssCodeSplit: false,
      rollupOptions: {
        input: path.resolve(__dirname, 'index.html'),
      },
    },
    server: {
      port: 5173,
      strictPort: false,
    },
  };
});
