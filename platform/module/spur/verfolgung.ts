/*
 * Die An/Aus-Vorliebe der Aufzeichnung — sie überlebt Reload und Tab.
 *
 * Stand bis zur Plattform-Extraktion in src/spur.ts der App; der
 * Einstellungsabschnitt braucht sie aber, und der liegt jetzt hier. Ein
 * „Aus" darf nicht am nächsten Ladevorgang wieder „An" sein.
 *
 * Der Präfix kommt aus der App-Konfiguration (@platform/konfig); für
 * uebung/modern bleibt der Schlüssel damit 'modern-verfolgung-an'.
 *
 * Das Hörerregister meldet Pause/Fortsetzen an den Datenspende-Knopf in der
 * Kopfleiste (werkzeug.tsx) — der lebt außerhalb des Fensters, das den
 * Schalter stellt, und muss trotzdem sofort den richtigen Zustand zeigen.
 */
import type { Spur } from './runtime/spur';
import { speicher } from '@platform/konfig';

const SPEICHER = () => speicher('verfolgung-an');

const hoerer = new Set<(an: boolean) => void>();

export function ladeVerfolgungAn(): boolean {
  try {
    const wert = localStorage.getItem(SPEICHER());
    if (wert !== null) return wert === 'ja';
  } catch {
    /* fallback für privates Surfen o. Ä. */
  }
  return true;
}

export function speichereVerfolgungAn(an: boolean): void {
  try {
    localStorage.setItem(SPEICHER(), an ? 'ja' : 'nein');
  } catch {
    /* ignore storage errors */
  }
}

export function beiVerfolgungWechsel(fn: (an: boolean) => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

/* Pausiert/setzt fort, persistiert die Vorliebe und meldet den Wechsel —
 * die eine Stelle, über die sowohl das Datenspende-Fenster als auch (falls
 * je nötig) andere Aufrufer den Schalter stellen. */
export function schalteVerfolgung(spur: Spur, an: boolean): void {
  if (an) spur.resume();
  else spur.pause();
  speichereVerfolgungAn(an);
  for (const fn of hoerer) fn(an);
}
