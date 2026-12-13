/*
 * Tests der Plattform. Anders als uebung/modern hat die Plattform keinen
 * eigenen Build — sie wird von den Apps als Quellcode über den Alias
 * @platform eingebunden. Diese Konfiguration existiert nur für `npm test`
 * und spiegelt die Transformationen, die eine App mitbringen muss:
 * yamlAlsModul für den Content-Baum und jsdom als Umgebung.
 *
 * @inhalt zeigt auf fixture/content — den minimalen Content-Baum, gegen den
 * die Rahmenkomponenten hier geprüft werden. Der echte A–F-Baum wird nur in
 * uebung/modern getestet.
 */
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { yamlAlsModul } from './build/yaml';

export default defineConfig({
  plugins: [yamlAlsModul(), react()],
  resolve: {
    alias: {
      '@platform': resolve(__dirname, 'src'),
      '@modul': resolve(__dirname, 'module'),
      '@inhalt': resolve(__dirname, 'fixture/content'),
    },
  },
  test: {
    environment: 'jsdom',
  },
});
