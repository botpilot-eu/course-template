/*
 * Die Datenformen der Vertonung — geteilt zwischen Aufnahme, Wiedergabe,
 * Speicher und Zip-Paket. Wie spur/types.ts: nur Typen, keine Logik, nichts
 * Browser- oder Node-Spezifisches, damit jede Seite diese Datei importieren
 * kann (auch die reinen Tests ohne DOM).
 *
 * Bezeichner sind deutsch, nicht englisch wie in spur/: dieses Modul liest
 * aus src/platform/feedback.ts und ist damit an diese App gebunden — dieselbe
 * Begründung wie in chat/README.md.
 */

/* ---- Ereignisse: die kleine, von Hand editierbare Liste ---- */

export type EreignisArt = 'klick' | 'wert' | 'rollen' | 'sprung';

export interface Ereignis {
  /* Millisekunden seit Szenenbeginn. Die Tonspur ist die Uhr. */
  ms: number;
  art: EreignisArt;
  /* Zielbeschreibung, wie sie beschreibeZiel() in @platform/kern/ziel.ts
   * liefert — mark gewinnt vor target, beides kann fehlen (rollen/sprung). */
  marke?: string;
  ziel?: string;
  /* Lesbare Beschriftung, damit die Ereignisliste ohne Selektorkunde
   * verständlich bleibt (aria-label / title / sichtbarer Text). Beim
   * Wiederfinden dient sie zum Unterscheiden gleicher Pfade, nie als
   * Bedingung — siehe ziel.ts. */
  beschriftung?: string;
  /* Position unter allen Elementen mit demselben Pfad; nur gesetzt, wenn es
   * nicht das erste ist. Letzter Ausweg beim Wiederfinden. */
  nr?: number;
  /* Nur bei 'wert': der Wert, den das Bedienelement danach trägt. */
  wert?: string;
  /* Nur bei 'klick': Klickpunkt relativ zum Ziel (0…1), für den Zeiger. */
  x?: number;
  y?: number;
  /* Nur bei 'rollen': Scrollposition des Fensters. */
  rollenY?: number;
  /* Nur bei 'sprung': die neue Adresse (#/A/3). */
  hash?: string;
}

/* ---- Zeigerbahn: die große, gerasterte Datenmenge ----
 *
 * Getrennt von den Ereignissen, weil sie zwei verschiedene Dinge sind: die
 * Bahn ist Massenware und wird nie von Hand bearbeitet, die Ereignisliste ist
 * klein und editierbar.
 *
 * Zwei Sparmaßnahmen, weil eine ruhende Maus den Löwenanteil ausmacht:
 * Differenzen statt Absolutwerte, und Stillstand als Zähler statt als
 * Wiederholung. Wer eine Minute lang redet, ohne die Maus zu bewegen,
 * kostet damit eine Zahl statt sechshundert Nullpaare. */

export type Zeigerschritt =
  /* Erster Eintrag: absolute Position. Danach: Differenz zum vorigen Punkt. */
  | [number, number]
  /* n Raster ohne Bewegung. */
  | number;

export interface Zeigerbahn {
  /* Rasterabstand in Millisekunden. */
  abstandMs: number;
  /* Zeitpunkt des ersten Rasterpunktes. Davor gibt es keinen Zeiger: die
   * Bahn beginnt erst mit dem ersten Klick, nicht mit der Aufnahme (fehlt in
   * Aufnahmen der ersten Fassung, dann gilt 0). */
  abMs?: number;
  punkte: Zeigerschritt[];
}

/* ---- Medien: eingeblendete Bilder ---- */

export type MedienArt = 'voll' | 'ecke';

export interface Medienmarke {
  /* Eigene Kennung, weil ein Bild mehrfach in der Liste stehen darf
   * (Duplizieren) — der Dateipfad ist dann nicht mehr eindeutig. Fehlt in
   * Aufnahmen der ersten Fassung; dann tritt der Pfad an seine Stelle. */
  id?: string;
  /* Ohne Zeiten ist der Eintrag ausgeblendet: er wartet darauf, mit „B"
   * eingeblendet zu werden. */
  abMs?: number;
  bisMs?: number;
  /* Pfad im Zip, z. B. "szene-1/folie-1.png" — zugleich der Schlüssel,
   * unter dem der Blob im Speicher liegt. Mehrere Einträge dürfen sich
   * denselben Pfad teilen. */
  datei: string;
  art: MedienArt;
}

/* Schlüssel für Listen und Vergleiche — verträgt Einträge ohne id. */
export function medienSchluessel(m: Medienmarke, index: number): string {
  return m.id ?? `${m.datei}#${index}`;
}

let medienZaehler = 0;

export function neueMedienId(): string {
  medienZaehler += 1;
  return `m${Date.now().toString(36)}-${medienZaehler}`;
}

export function istEingeblendet(m: Medienmarke): boolean {
  return m.abMs !== undefined && m.bisMs !== undefined;
}

/* ---- Der Ausgangszustand einer Szene ----
 *
 * Damit die Wiedergabe die Station in genau den Zustand versetzt, in dem die
 * Aufnahme begonnen hat: alle 'modern-'-Schlüssel aus dem localStorage
 * (Fortschritt und Stationswerte), die Adresse und der Zufallssamen. */

export interface Startzustand {
  hash: string;
  sprache: string;
  seed: number;
  fenster: { breite: number; hoehe: number };
  /* Wie weit die Seite beim Aufnahmestart gescrollt war — sonst beginnt die
   * Wiedergabe oben, während die Erzählung schon in der Mitte einsetzt. */
  rollenY?: number;
  speicher: Record<string, string>;
}

/* ---- Szene ---- */

export interface Szene {
  id: string;
  name: string;
  dauerMs: number;
  start: Startzustand;
  /* Pfad der Tonspur im Zip; fehlt, solange nur Ereignisse aufgenommen
   * wurden (Mikrofon abgelehnt). */
  audio?: string;
  ereignisse: Ereignis[];
  zeiger: Zeigerbahn;
  medien: Medienmarke[];
}

/* ---- Projekt ---- */

export interface Projekt {
  id: string;
  name: string;
  szenen: Szene[];
}

export const STANDARD_PROJEKT_ID = 'standard';
export const STANDARD_PROJEKT_NAME = 'Erster Versuch';

export function erzeugeStandardProjekt(): Projekt {
  return {
    id: STANDARD_PROJEKT_ID,
    name: STANDARD_PROJEKT_NAME,
    szenen: [],
  };
}

export function neuesProjekt(name: string, id?: string): Projekt {
  return {
    id: id ?? `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    szenen: [],
  };
}

/* ---- Die Steuerdatei (steuerung.json im Zip) ---- */

export const VERTONUNG_FORMAT = 1;

export interface Steuerdatei {
  vertonung: typeof VERTONUNG_FORMAT;
  erstellt: string; // ISO
  app: string;
  build: string;
  szenen: Szene[];
}

/* ---- Fehler ----
 *
 * Deutsch wie InhaltsFehler in src/inhalt/schema.ts, weil die Meldung im
 * Fenster steht und ein Studierender sie lesen muss. */

export class VertonungsFehler extends Error {
  constructor(nachricht: string) {
    super(nachricht);
    this.name = 'VertonungsFehler';
  }
}
