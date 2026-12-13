/*
 * An/Aus der Vertonung und der Offen-Zustand ihres Fensters. Muster:
 * src/platform/feedback.ts (Modul-Set als Hörerregister, try/catch um jeden
 * localStorage-Zugriff, Werte 'ja'/'nein').
 *
 * Der Zustand lebt hier und nicht als React-State, weil der Schalter im
 * FeedbackFenster sitzt und das Vertonungsfenster in App.tsx — zwei
 * verschiedene React-Teilbäume, genau wie bei chat/einstellungen.ts.
 *
 * Standard ist AUS. Das ist wichtig: solange niemand einschaltet, wird nichts
 * aus vertonung/ geladen, kein Mikrofon angefragt und kein IndexedDB geöffnet.
 * Die 38 Stationen, die test/stationen.test.tsx in jsdom rendert, bleiben
 * davon unberührt — dieselbe Vorsicht, die src/spur.ts:1-11 begründet.
 */
import { speicher } from '@platform/konfig';
export const VERTONUNG_SPEICHER = () => speicher('vertonung-an');

const hoerer = new Set<(an: boolean) => void>();

export function ladeVertonungAn(): boolean {
  try {
    return localStorage.getItem(VERTONUNG_SPEICHER()) === 'ja';
  } catch {
    return false;
  }
}

export function setzVertonungAn(an: boolean): void {
  try {
    localStorage.setItem(VERTONUNG_SPEICHER(), an ? 'ja' : 'nein');
  } catch {
    /* privates Surfen o. Ä. */
  }
  for (const fn of hoerer) fn(an);
}

export function beiVertonungWechsel(fn: (an: boolean) => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}
