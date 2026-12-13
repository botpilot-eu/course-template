/*
 * Tour: geführter Rundgang durch die Plattform-Bedienelemente. Frei
 * schwebendes Fenster wie Feedback/Chat (siehe rahmen/Tour.tsx), ausgelöst
 * über "Tour starten" in der Hilfe. Muster von chat/einstellungen.ts
 * (Modul-Set als Hörerregister) — offen und schritt leben hier, nicht als
 * React-State in App.tsx, weil das Fenster einen Stationswechsel während
 * der Tour überstehen muss (siehe Reiter-Klick in RAHMEN_SCHRITTE unten).
 */
import { inhalt } from './inhalt/lade';
import { werkzeuge } from './werkzeuge/registry';

export interface TourSchritt {
  id: string;
  /* Kandidaten der Reihe nach; der erste Treffer im DOM wird markiert —
   * manche Ziele (Buch-Knopf, Chat-Knopf) existieren nur in manchen
   * Übungen bzw. nur mit hinterlegtem API-Schlüssel. */
  selektoren: string[];
}

/* Die Schritte des Rahmens. Was danach kommt, tragen die angemeldeten
 * Werkzeuge bei — vorher standen '.feedback-knopf' und '.chat-knopf' hier
 * fest, obwohl die Plattform diese Module nicht kennen soll. Eine Funktion
 * statt einer Konstanten, weil sich Werkzeuge nach dem Auswerten dieses
 * Moduls anmelden. */
const RAHMEN_SCHRITTE: TourSchritt[] = [
  { id: 'uebungen', selektoren: ['.typ'] },
  { id: 'tabs', selektoren: ['.reiterwerk'] },
  { id: 'farben', selektoren: ['.wegwahl'] },
  { id: 'aufgaben', selektoren: ['.auftrag', '.band'] },
  { id: 'fortschritt', selektoren: ['.reiterwerk'] },
  { id: 'schnellweg', selektoren: ['.wegwahl'] },
  { id: 'bausteine', selektoren: ['.direkt-oben .reihe .knopf', '.reiterwerk'] },
];

/* Ein Schritt, dessen Ziele im DOM nicht auflösen, entfällt — nötig für
 * Wirte wie den SCORM-Overlay, die die Rahmen-Selektoren (.reiterwerk,
 * .wegwahl, …) nicht kennen. In der Übungsplattform selbst ändert das
 * nichts, weil dort jeder RAHMEN_SCHRITT ein reales Ziel hat. */
export function tourSchritte(): TourSchritt[] {
  const alle = [...RAHMEN_SCHRITTE, ...werkzeuge().flatMap((w) => w.tourSchritte ?? [])];
  if (typeof document === 'undefined') return alle;
  return alle.filter((s) => s.selektoren.some((sel) => document.querySelector(sel)));
}

const offenHoerer = new Set<(offen: boolean) => void>();
const schrittHoerer = new Set<(schritt: number) => void>();
let offen = false;
let schritt = 0;

function ersteUebungId(): string | undefined {
  return inhalt.uebersicht.kette.find((k) => k.uebung !== undefined)?.uebung;
}

export function istTourOffen(): boolean {
  return offen;
}

export function holeTourSchritt(): number {
  return schritt;
}

/* Startet (oder beendet) die Tour. Beim Start: Schritt 0, und — falls
 * gerade keine Übungsseite offen ist (z. B. Erstbesuch auf der Übersicht)
 * — Sprung zur ersten Übung der Kette, damit es überhaupt etwas zu
 * markieren gibt. */
export function schalteTour(offenNeu = !offen): void {
  offen = offenNeu;
  if (offenNeu) {
    schritt = 0;
    if (!/^#\/[^/]+/.test(window.location.hash)) {
      const id = ersteUebungId();
      if (id !== undefined) window.location.hash = `#/${id}`;
    }
  }
  for (const fn of offenHoerer) fn(offen);
  for (const fn of schrittHoerer) fn(schritt);
}

export function tourWeiter(): void {
  if (schritt >= tourSchritte().length - 1) {
    schalteTour(false);
    return;
  }
  schritt += 1;
  for (const fn of schrittHoerer) fn(schritt);
}

export function tourZurueck(): void {
  if (schritt <= 0) return;
  schritt -= 1;
  for (const fn of schrittHoerer) fn(schritt);
}

export function beiTourOffenWechsel(fn: (offen: boolean) => void): () => void {
  offenHoerer.add(fn);
  return () => {
    offenHoerer.delete(fn);
  };
}

export function beiTourSchrittWechsel(fn: (schritt: number) => void): () => void {
  schrittHoerer.add(fn);
  return () => {
    schrittHoerer.delete(fn);
  };
}
