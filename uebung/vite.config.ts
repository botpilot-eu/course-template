import { defineConfig } from 'vitest/config';
import { searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { spurPlugin } from '../platform/module/spur/build/plugin';
import { yamlAlsModul } from '../platform/build/yaml';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      allow: [searchForWorkspaceRoot(process.cwd()), resolve(__dirname, '..')],
    },
  },
  build: {
    sourcemap: 'hidden',
  },
  plugins: [yamlAlsModul(), spurPlugin(), react()],
  /*
   * Die Plattform wird als Quellcode eingebunden, liegt aber in einem eigenen
   * npm-Projekt mit eigenen node_modules (für ihre eigenen Tests). Ohne
   * dedupe landet jede gemeinsame Bibliothek zweimal im Bundle (siehe
   * platform/README.md).
   */
  resolve: {
    dedupe: ['react', 'react-dom', 'react-markdown', 'remark-gfm', 'rehype-raw', 'js-yaml'],
    alias: {
      '@inhalt': resolve(__dirname, 'content', 'de'),
      '@platform': resolve(__dirname, '../platform/src'),
      '@modul': resolve(__dirname, '../platform/module'),
    },
  },
  test: {
    environment: 'jsdom',
  },
});
