/*
 * Baut den Systemprompt aus dem, was der Lernende gerade vor sich hat:
 * Breadcrumb + zuletzt angeklicktes Element + ein kurzer, übungsspezifischer
 * Kontext-Abschnitt aus content/<sprache>/<uebung>/chatsystem.md (falls
 * vorhanden). Nutzt die vorhandenen Leser aus src/platform/feedback.ts
 * (leseAktuelleUebungId, leseTabKrume, beschreibeZiel) — keine zweite
 * Implementierung davon.
 *
 * chatsystem.md ist bewusst kurz gehalten: das Modell kennt Sprachmodelle
 * bereits aus seinem Weltwissen, es braucht nur die Übersetzung von "was
 * diese Übung mit welchem Begriff meint" — keine Wiederholung der Inhalte.
 */
import { beschreibeZiel } from '@platform/kern/ziel';
import { leseAktuelleUebungId, leseTabKrume } from '@platform/kern/krume';
import { inhalt } from '@platform/inhalt/lade';
import { SPRACHE } from '@platform/sprache';

const SPRACHHINWEIS: Record<string, string> = {
  de: 'Antworte auf Deutsch.',
  'de-leicht': 'Antworte auf Deutsch, in Leichter Sprache: kurze Sätze, einfache Wörter.',
  en: 'Answer in English.',
};

export function holeSelektionsText(ziel: Element | null): string | null {
  const lebendig = ziel !== null && ziel.isConnected ? ziel : null;
  if (!lebendig) return null;
  const { label } = beschreibeZiel(lebendig);
  return label || null;
}

export function baueSystemprompt(ziel: Element | null): string {
  const zeilen = [
    'Du bist ein Lern-Assistent in einem interaktiven Kurs über Sprachmodelle. ' +
      'Antworte kurz und konkret auf das, wonach gefragt wird.',
  ];

  const uebungId = leseAktuelleUebungId();
  const chatsystem = uebungId ? inhalt.chatsystem[uebungId] : undefined;
  if (chatsystem) zeilen.push(chatsystem.trim());

  const krume = leseTabKrume();
  if (krume) zeilen.push(`Aktuelle Stelle im Kurs: ${krume}`);

  const selektion = holeSelektionsText(ziel);
  if (selektion) zeilen.push(`Zuletzt angeklicktes Element: "${selektion}"`);

  zeilen.push(SPRACHHINWEIS[SPRACHE] ?? SPRACHHINWEIS.de);

  return zeilen.join('\n');
}
