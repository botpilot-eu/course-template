/*
 * Werkzeuge — die Umkehr der Abhängigkeit zwischen Plattform und Modulen.
 *
 * Vorher importierten Kopf.tsx, EinstellungenDialog.tsx und App.tsx die
 * Module chat, vertonung, feedback und spur namentlich: die Plattform kannte
 * jedes einzelne, und eine zweite Übung hätte alle vier zwangsweise
 * mitbekommen. Jetzt meldet sich jedes Modul selbst an, und der Rahmen
 * rendert nur noch die Liste.
 *
 * Ein Werkzeug kann bis zu fünf Dinge beitragen:
 *   Knopf          ein Symbol in der Kopfleiste (darf null liefern, wenn es
 *                  gerade nicht angeboten werden soll)
 *   Fenster        ein Overlay neben der Route in App.tsx. Es kennt sein
 *                  eigenes An/Aus selbst — die Plattform fragt nicht danach.
 *   Einstellungen  ein Abschnitt im Einstellungsdialog
 *   tourSchritte   Stationen im geführten Rundgang
 *   hilfeAbschnitt ein <details> im Hilfe-Overlay (rahmen/Hilfe.tsx), aus
 *                  den Textschlüsseln hilfe-<id>-titel/-text — dieselbe
 *                  Umkehr wie tourSchritte: die Plattform kennt kein Modul,
 *                  ein Werkzeug meldet seinen eigenen Erklärtext an.
 *
 * `rang` bestimmt die Reihenfolge — in der Kopfleiste, im Dialog und in der
 * Tour. Die Vergabe steht in der App (siehe modern/src/werkzeuge.ts), damit
 * dort auf einen Blick steht, in welcher Folge die Symbole erscheinen.
 */
import type { ComponentType } from 'react';
import type { TourSchritt } from '../tour';

export interface Werkzeug {
  id: string;
  rang: number;
  Knopf?: ComponentType;
  Fenster?: ComponentType;
  Einstellungen?: ComponentType;
  tourSchritte?: TourSchritt[];
  hilfeAbschnitt?: boolean;
}

const liste: Werkzeug[] = [];

export function registriereWerkzeug(w: Werkzeug): void {
  /* Gleiche Id ersetzt statt verdoppelt — Tests registrieren mehrfach, weil
   * das Registrierungsmodul je Testdatei einmal ausgewertet wird. */
  const i = liste.findIndex((x) => x.id === w.id);
  if (i >= 0) liste[i] = w;
  else liste.push(w);
  liste.sort((a, b) => a.rang - b.rang);
}

export function werkzeuge(): readonly Werkzeug[] {
  return liste;
}

/* Nur für Tests, die ohne Werkzeuge rendern wollen. */
export function leereWerkzeuge(): void {
  liste.length = 0;
}
