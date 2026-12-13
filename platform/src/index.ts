/*
 * Die öffentliche Fläche der Plattform — was eine App und ihre
 * Custom-Bausteine brauchen, an einer Stelle und benannt.
 *
 * Tiefe Importe (@platform/zustand/StationContext) funktionieren weiter und
 * sind in uebung/modern historisch gewachsen; für neue Apps ist dies der
 * dokumentierte Weg. Was hier nicht steht, ist Innenleben und darf sich
 * ändern.
 */

/* ---- Einstieg: in dieser Reihenfolge aufrufen ---- */
export { konfiguriere, konfig, speicher, type Konfiguration } from './konfig';
export { setzeInhalt } from './inhalt/lade';
export { setzeBloecke, type BlockKomponente, type BloeckeRegistry } from './bloecke/blockRegistry';
export { registriereWerkzeug, werkzeuge, type Werkzeug } from './werkzeuge/registry';
export { startPlattform } from './start';

/* ---- Was Custom-Bausteine benutzen ---- */
export { nutzeStation, nutzeTabWert, type StationApi } from './zustand/StationContext';
export { t, tf, zahl } from './texte';
export { fuelle, holeText } from './inhalt/lade';
export { Markdown, MarkdownZeile } from './bloecke/Markdown';
export { useHinweis } from './kern/useHinweis';

/* ---- Der Inhalt, für Werkzeuge und Seiten ---- */
export { inhalt, inhalte, type Inhalt, type Texte, type Uebersicht, type KettenEintrag } from './inhalt/lade';
export type {
  Block,
  Auftrag,
  Kapitel,
  MerkArt,
  Sortierbrett,
  SortierFach,
  SortierKarte,
  StationEintrag,
  Tab,
  Uebung,
} from './inhalt/schema';
export { InhaltsFehler } from './inhalt/schema';

/* ---- Sprache ---- */
export {
  SPRACHE,
  SPRACHEN,
  beiSprachwechsel,
  istSprache,
  spracheHtmlLang,
  spracheKurz,
  spracheName,
  uebernimmSprachKonfiguration,
  verfuegbareSprachen,
  wechsleSprache,
  type Sprache,
} from './sprache';

/* ---- Thema (hell/dunkel) ---- */
export {
  THEMA,
  THEMEN,
  beiThemawechsel,
  istMehrThemenPaket,
  istThema,
  uebernimmThemaKonfiguration,
  wechsleThema,
  type Thema,
} from './thema';

/* ---- Was Werkzeuge aus dem DOM lesen dürfen ---- */
export { beschreibeZiel, sinnvollesZiel, kompakterPfad, kappeText, kappeMitAuslassung } from './kern/ziel';
export { leseAktuelleUebungId, leseTabKrume } from './kern/krume';
export { useZiehFenster } from './rahmen/useZiehFenster';
