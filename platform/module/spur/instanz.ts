/*
 * Die eine spur-Instanz der laufenden App.
 *
 * startSpur() braucht den Katalog, und der entsteht app-seitig (Vite-Plugin,
 * virtuelles Modul 'spur:catalog') — die Instanz kann darum nicht hier
 * erzeugt werden. Sie wird gesetzt: die App ruft setzeSpur() beim Start,
 * andere Module holen sie über holeSpur().
 *
 * Vorher importierten feedback und der Einstellungsdialog `spur` direkt aus
 * src/spur.ts der App; das band die Plattform an eine App-Datei.
 *
 * holeSpur() wirft nicht, wenn nichts gesetzt ist, sondern liefert
 * undefined — Aufrufer laufen dann still weiter. Ein fehlendes spur darf nie
 * die Übung anhalten, das ist dieselbe Zusage wie in runtime/spur.ts.
 */
import type { Spur } from './runtime/spur';

let instanz: Spur | undefined;

export function setzeSpur(s: Spur): void {
  instanz = s;
}

export function holeSpur(): Spur | undefined {
  return instanz;
}
