/*
 * Hilfe-Overlay: "gesehen"-Merker (localStorage) + Sichtbarkeits-Zustand.
 * Muster von chat/einstellungen.ts (Modul-Set als Hörerregister, try/catch
 * um jeden localStorage-Zugriff). offen lebt hier und nicht als React-State
 * in App.tsx, weil der auslösende "?"-Knopf in Kopf.tsx sitzt — innerhalb
 * von UebungsSeite, die bei jedem Stationswechsel remountet — während das
 * Overlay selbst in App.tsx sitzt, damit es Stationswechsel übersteht.
 */
import { speicher } from './konfig';
const GESEHEN_SPEICHER = () => speicher('hilfe-gesehen');

const offenHoerer = new Set<(offen: boolean) => void>();
let offen = false;

export function ladeHilfeGesehen(): boolean {
  try {
    return localStorage.getItem(GESEHEN_SPEICHER()) === 'ja';
  } catch {
    return false;
  }
}

export function setzHilfeGesehen(gesehen: boolean): void {
  try {
    localStorage.setItem(GESEHEN_SPEICHER(), gesehen ? 'ja' : 'nein');
  } catch {
    /* privates Surfen o. Ä. */
  }
}

export function istHilfeOffen(): boolean {
  return offen;
}

export function schalteHilfe(offenNeu = !offen): void {
  offen = offenNeu;
  for (const fn of offenHoerer) fn(offen);
}

export function beiHilfeOffenWechsel(fn: (offen: boolean) => void): () => void {
  offenHoerer.add(fn);
  return () => {
    offenHoerer.delete(fn);
  };
}
