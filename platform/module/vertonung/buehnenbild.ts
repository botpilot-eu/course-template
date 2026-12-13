/*
 * Was während einer Wiedergabe über der Station liegt: der Mauszeiger, ein
 * Klickring und die eingeblendete Folie.
 *
 * Der Zustand lebt hier als Modulvariable mit Hörerregister, nicht als
 * React-State — dieselbe Begründung wie bei feedback.ts und
 * chat/einstellungen.ts: das Vertonungsfenster (das die Wiedergabe startet)
 * und die Bühne (die sie zeigt) hängen in verschiedenen Teilbäumen, und die
 * Bühne muss einen Stationswechsel mitten in der Szene überleben.
 */
import type { MedienArt } from './typen';
import type { Punkt } from './zeitachse';

export interface Buehnenbild {
  laeuft: boolean;
  zeiger: Punkt | null;
  klick: boolean;
  medium?: { url: string; art: MedienArt };
}

const LEER: Buehnenbild = { laeuft: false, zeiger: null, klick: false };

let bild: Buehnenbild = LEER;
const hoerer = new Set<(b: Buehnenbild) => void>();

export function holeBuehnenbild(): Buehnenbild {
  return bild;
}

export function setzeBuehnenbild(neu: Buehnenbild): void {
  bild = neu;
  for (const fn of hoerer) fn(bild);
}

export function raeumeBuehne(): void {
  setzeBuehnenbild(LEER);
}

export function beiBuehnenWechsel(fn: (b: Buehnenbild) => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}
