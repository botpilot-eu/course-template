/*
 * Zugriff auf die Plattform-UI-Texte (content/<sprache>/texte.yaml).
 * Alles, was die Plattform selbst beschriftet, kommt hier durch —
 * das ist die Stelle, die die Sprachpakete synchron hält.
 */
import { fuelle, holeText, inhalt } from './inhalt/lade';

export function t(schluessel: string): string {
  return holeText(inhalt.texte, schluessel);
}

export function tf(schluessel: string, werte: Record<string, string | number>): string {
  return fuelle(t(schluessel), werte);
}

/*
 * Zahlen in der Schreibweise der Sprache (texte.yaml: zahl-locale).
 * Jede sichtbare Zahl geht hier durch — sonst mischen sich Dezimalkomma und
 * Dezimalpunkt in derselben Oberfläche („1,00" neben „0.8 %").
 */
export function zahl(n: number, nach = 0): string {
  return n.toLocaleString(t('zahl-locale'), { minimumFractionDigits: nach, maximumFractionDigits: nach });
}
