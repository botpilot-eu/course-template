/*
 * Der Ausgangszustand einer Szene: alles, was die Übung über den Reload
 * hinweg behält, plus die Adresse.
 *
 * Warum das reicht: der gesamte fortbestehende Übungszustand liegt in genau
 * zwei localStorage-Familien — modern-fortschritt-<Übung> (die gemeldeten
 * Signale, src/platform/zustand/fortschritt.ts) und
 * modern-werte-<Übung>-<Station> (Temperatur, gewähltes Modell, Radgewinner …,
 * src/platform/zustand/StationContext.tsx). Wer beide zurückschreibt und dann
 * die Adresse setzt, bekommt eine Station, die exakt so dasteht wie zu
 * Aufnahmebeginn: der Hash-Wechsel remountet UebungsSeite (App.tsx), und der
 * StationProvider liest die Werte frisch aus dem localStorage.
 *
 * Bewusst NICHT im Schnappschuss: modern-sprache, modern-feedback-an,
 * modern-vertonung-an, modern-hilfe-gesehen, modern-rad-palette. Das sind
 * Vorlieben des Betrachters, keine Übungsdaten — eine Wiedergabe darf dem
 * Dozenten nicht die Sprache umstellen oder sein Feedback-Fenster zuklappen.
 */
import { speicher } from '@platform/konfig';
import { FORTSCHRITT_FAMILIE } from '@platform/zustand/fortschritt';
import { WERTE_FAMILIE } from '@platform/zustand/StationContext';
import type { Startzustand } from './typen';

const FAMILIEN = () => [speicher(FORTSCHRITT_FAMILIE), speicher(WERTE_FAMILIE)];

function gehoertDazu(schluessel: string): boolean {
  return FAMILIEN().some((f) => schluessel.startsWith(f));
}

export function leseUebungsSpeicher(): Record<string, string> {
  const aus: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && gehoertDazu(k)) {
        const wert = localStorage.getItem(k);
        if (wert !== null) aus[k] = wert;
      }
    }
  } catch {
    /* privates Surfen o. Ä. — dann eben ohne Schnappschuss */
  }
  return aus;
}

export function schnappschuss(seed: number, sprache: string): Startzustand {
  return {
    /* Der aktive Reiter steckt in der Adresse: UebungsSeite zieht sie bei
     * jedem Stationswechsel per replaceState nach. */
    hash: typeof window !== 'undefined' ? window.location.hash : '',
    sprache,
    seed,
    fenster: {
      breite: typeof window !== 'undefined' ? window.innerWidth : 0,
      hoehe: typeof window !== 'undefined' ? window.innerHeight : 0,
    },
    rollenY: typeof window !== 'undefined' ? Math.round(window.scrollY) : 0,
    speicher: leseUebungsSpeicher(),
  };
}

/*
 * Erst wegräumen, dann einspielen: sonst bliebe ein Fortschritt stehen, den
 * es zur Aufnahmezeit noch nicht gab, und die Station stünde weiter, als die
 * Erzählung sie zeigt.
 *
 * Der Hash wird nur hier gesetzt — nie mitten in einer Szene. Stationswechsel
 * während der Wiedergabe laufen über einen Klick auf den Reiter, weil
 * UebungsSeite.tsx dafür bewusst history.replaceState benutzt: ein
 * hashchange würde den Stationszustand wegwerfen.
 */
export function stelleHer(start: Startzustand): boolean {
  let hashGewechselt = false;
  try {
    const weg: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && gehoertDazu(k)) weg.push(k);
    }
    for (const k of weg) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(start.speicher)) localStorage.setItem(k, v);
  } catch {
    /* ohne Speicher spielt die Szene trotzdem, nur eben ab Werkszustand */
  }
  if (typeof window !== 'undefined' && start.hash && window.location.hash !== start.hash) {
    window.location.hash = start.hash;
    hashGewechselt = true;
  }
  /* Ohne Animation: die Wiedergabe soll dort *beginnen*, nicht dorthin
   * fahren. Nach einem Hash-Wechsel scrollt UebungsSeite selbst nach oben,
   * deshalb kommt der Sprung dort erst im nächsten Rahmen. */
  const ziel = start.rollenY;
  if (typeof window !== 'undefined' && ziel !== undefined) {
    const rolle = () => window.scrollTo({ top: ziel, behavior: 'auto' });
    if (hashGewechselt && typeof requestAnimationFrame === 'function') requestAnimationFrame(rolle);
    else rolle();
  }
  return hashGewechselt;
}
