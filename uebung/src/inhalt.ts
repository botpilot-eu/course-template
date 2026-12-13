/*
 * Der Content-Baum dieser App. @inhalt zeigt auf content/de (siehe
 * vite.config.ts) — nur eine Sprache, kein Umschalten zur Laufzeit.
 *
 * Re-Export von lade.ts, damit ein Importeur nicht beides holen muss: wer
 * `inhalt` von hier nimmt, hat damit auch garantiert, dass setzeInhalt()
 * gelaufen ist. `inhalt` bleibt dabei ein Live-Binding.
 */
import './konfig';
import { setzeInhalt } from '@platform/inhalt/lade';

setzeInhalt(
  import.meta.glob('@inhalt/**/*.yaml', { eager: true, import: 'default' }),
  import.meta.glob('@inhalt/**/*.md', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
);

export * from '@platform/inhalt/lade';
