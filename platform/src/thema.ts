/*
 * Hell/Dunkel-Umschalter. Anders als die Sprache (sprache.ts) braucht ein
 * Themenwechsel keinen Remount des Baums — er ändert nur ein Attribut am
 * <html>-Element, und tokens.css erledigt den Rest über CSS-Variablen.
 *
 * Welche Themen es gibt und welches die Vorgabe ist, kommt aus konfig.ts.
 * Vorgabe der Plattform: nur 'dunkel' — dann bietet der Einstellungsdialog
 * keinen Umschalter an (istMehrThemenPaket()), und tokens.css liest seine
 * Werte aus dem unangetasteten :root.
 */
import { konfig, speicher } from './konfig';

export type Thema = string;

export function THEMEN(): readonly Thema[] {
  return konfig().themen;
}

export function istThema(wert: string): wert is Thema {
  return konfig().themen.includes(wert);
}

export function istMehrThemenPaket(): boolean {
  return konfig().themen.length > 1;
}

export function themaSpeicherSchluessel(): string {
  return speicher('thema');
}

function ladeGespeichertesThema(): Thema | null {
  try {
    const wert = localStorage.getItem(themaSpeicherSchluessel());
    if (wert && istThema(wert)) return wert;
  } catch {
    /* privates Surfen o. Ä. */
  }
  return null;
}

function startThema(): Thema {
  return ladeGespeichertesThema() ?? konfig().themaVorgabe;
}

/* Live-Binding wie SPRACHE in sprache.ts — nach konfiguriere() über
 * uebernimmThemaKonfiguration() neu berechnet. */
export let THEMA: Thema = startThema();

export function uebernimmThemaKonfiguration(): void {
  THEMA = startThema();
}

function merkeThema(id: Thema): void {
  try {
    localStorage.setItem(themaSpeicherSchluessel(), id);
  } catch {
    /* ignore */
  }
}

const hoerer = new Set<(t: Thema) => void>();

export function beiThemawechsel(fn: (t: Thema) => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

/* Setzt THEMA, data-thema am <html> und benachrichtigt Hörer (z. B. den
 * Einstellungsdialog, der den aktiven Knopf hervorhebt). */
export function wendeThemaAn(ziel: Thema): void {
  THEMA = ziel;
  document.documentElement.dataset.thema = ziel;
  for (const fn of hoerer) fn(ziel);
}

export function wechsleThema(ziel: Thema, merken = true): void {
  if (merken) merkeThema(ziel);
  if (ziel === THEMA) return;
  wendeThemaAn(ziel);
}
