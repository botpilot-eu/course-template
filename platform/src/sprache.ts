/*
 * Sprache der SPA. Einzel-Builds (start = de|de-leicht|en) backen einen Baum
 * ein; Umschalten lädt das Geschwister-Verzeichnis. start = 'alle' backt
 * alle und wechselt zur Laufzeit (live Bindings + Remount, siehe start.tsx).
 * Welche Sprachen der Umschalter anbietet, steht in data-sprachen am <html>.
 *
 * Welche Sprachen es überhaupt gibt und wie sie heißen, kommt aus konfig.ts
 * — bis zur Plattform-Extraktion stand die Liste ['de','de-leicht','en']
 * samt Eigennamen hier fest, ebenso das Vite-`define` __SPRACHE__.
 */
import { konfig, speicher } from './konfig';

export type Sprache = string;

export function SPRACHEN(): readonly Sprache[] {
  return konfig().sprachen;
}

export function istSprache(wert: string): wert is Sprache {
  return konfig().sprachen.includes(wert);
}

export function LAUFZEIT_UMSCHALT(): boolean {
  return konfig().start === 'alle';
}

export function spracheName(id: Sprache): string {
  return konfig().namen[id] ?? id;
}

export function spracheKurz(id: Sprache): string {
  return konfig().kurz[id] ?? id;
}

export function spracheHtmlLang(id: Sprache): string {
  return konfig().htmlLang[id] ?? id;
}

export function spracheSpeicherSchluessel(): string {
  return speicher('sprache');
}

function startSprache(): Sprache {
  const s = konfig().start;
  if (istSprache(s)) return s;
  return ladeGespeicherteSprache() ?? konfig().sprachen[0];
}

/* Live-Binding: wechsleSprache weist zu, Importe sehen den neuen Wert.
 * Wird von konfiguriereSprache() nach der Konfiguration gesetzt. */
export let SPRACHE: Sprache = startSprache();

/* Nach konfiguriere() aufrufen — SPRACHE wurde beim Auswerten dieses Moduls
 * aus der Vorgabe berechnet und muss die App-Konfiguration nachziehen. */
export function uebernimmSprachKonfiguration(): void {
  SPRACHE = startSprache();
}

export function merkeSprache(id: Sprache): void {
  try {
    localStorage.setItem(spracheSpeicherSchluessel(), id);
  } catch {
    /* privates Surfen o. Ä. */
  }
}

export function ladeGespeicherteSprache(): Sprache | null {
  try {
    const wert = localStorage.getItem(spracheSpeicherSchluessel());
    if (wert && istSprache(wert)) return wert;
  } catch {
    /* ignore */
  }
  return null;
}

function pfadSegmente(pathname: string): string[] {
  return pathname.replace(/\/index\.html$/i, '').split('/').filter(Boolean);
}

/* data-sprachen am <html>: eine Sprache in dist-de & Co., alle im kombinierten dist/. */
export function verfuegbareSprachen(): Sprache[] {
  const roh = document.documentElement.getAttribute('data-sprachen') ?? '';
  const liste = roh
    .split(',')
    .map((s) => s.trim())
    .filter(istSprache);
  return liste.length > 0 ? liste : [SPRACHE];
}

export function istMehrsprachigesPaket(): boolean {
  return verfuegbareSprachen().length > 1;
}

export function pfadZuSprache(
  ziel: Sprache,
  hier: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location
): string {
  const teile = pfadSegmente(hier.pathname);
  const letzte = teile[teile.length - 1];
  if (letzte && istSprache(letzte)) teile[teile.length - 1] = ziel;
  else teile.push(ziel);
  return `/${teile.join('/')}/` + hier.search + hier.hash;
}

const hoerer = new Set<(s: Sprache) => void>();

export function beiSprachwechsel(fn: (s: Sprache) => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

/* Setzt SPRACHE, html lang und benachrichtigt Hörer (Inhalt + React-Remount). */
export function wendeSpracheAn(ziel: Sprache): void {
  SPRACHE = ziel;
  document.documentElement.lang = spracheHtmlLang(ziel);
  for (const fn of hoerer) fn(ziel);
}

export function wechsleSprache(ziel: Sprache, merken = true): void {
  if (merken) merkeSprache(ziel);
  if (ziel === SPRACHE) return;
  if (LAUFZEIT_UMSCHALT()) {
    wendeSpracheAn(ziel);
    return;
  }
  window.location.assign(pfadZuSprache(ziel));
}
