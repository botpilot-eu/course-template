/*
 * Fortschritt und Freischalt-Logik ("Stationen freischalten — an konkrete
 * Handlungen, nicht an Zeit"). Pur und ohne React, damit testbar.
 *
 * Persistiert wird signalgenau je Tab (localStorage "<praefix>fortschritt-<Übung>"),
 * damit Teilfortschritt einen Reload überlebt. Die Häkchen-Logik entspricht
 * dem Original (uebung/A-wortvorhersager.html, Z. 812–831).
 */
import { speicher } from '../konfig';
import type { Auftrag, StationEintrag, Tab } from '../inhalt/schema';

export type Fortschritt = Record<string, string[]>; // Tab-Verzeichnis -> gemeldete Signale

export const FORTSCHRITT_FAMILIE = 'fortschritt-';
const SCHLUESSEL = (uebungId: string) => speicher(FORTSCHRITT_FAMILIE + uebungId);

export function ladeFortschritt(uebungId: string): Fortschritt {
  try {
    const roh = localStorage.getItem(SCHLUESSEL(uebungId));
    const daten = roh ? (JSON.parse(roh) as unknown) : {};
    if (typeof daten !== 'object' || daten === null || Array.isArray(daten)) return {};
    return Object.fromEntries(
      Object.entries(daten).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).map(String)])
    );
  } catch {
    return {};
  }
}

export function speichereFortschritt(uebungId: string, f: Fortschritt): void {
  try {
    localStorage.setItem(SCHLUESSEL(uebungId), JSON.stringify(f));
  } catch {
    /* privates Fenster o. ä. — Fortschritt gilt dann nur für die Sitzung */
  }
}

/* Das Signal, das einen Auftrag abhakt: deklariert oder "selbst-<n>". */
export function auftragsSignal(auftrag: Auftrag, index: number): string {
  return auftrag.signal ?? `selbst-${index + 1}`;
}

export function auftragErfuellt(auftrag: Auftrag, index: number, signale: ReadonlySet<string>): boolean {
  return signale.has(auftragsSignal(auftrag, index));
}

export function tabErledigt(tab: Tab, signale: ReadonlySet<string>): boolean {
  return tab.auftraege.every((a, i) => auftragErfuellt(a, i, signale));
}

/*
 * Höchste erreichbare Stationsnummer im Gründlich-Modus: Eine Station ist
 * erreichbar, wenn alle Vorgänger erledigt sind. "geplant"-Stationen (noch
 * nicht portiert) blockieren den Weg nicht — sie zählen als erledigt.
 */
export function maxErreichbar(stationen: StationEintrag[], istErledigt: (dir: string) => boolean): number {
  const sortiert = [...stationen].sort((a, b) => a.nr - b.nr);
  let max = sortiert.length > 0 ? sortiert[0].nr : 1;
  for (const st of sortiert) {
    max = st.nr;
    const fertig = st.dir === undefined ? true : istErledigt(st.dir);
    if (!fertig) break;
  }
  return max;
}

/*
 * Ist eine Station anklickbar? Im Schnellweg immer, im Gründlich-Modus bis
 * maxErreichbar; per Deep-Link freigesprungene Stationen (frei) ebenfalls.
 * Freies Labor (immerFrei) bleibt auch im Gründlich-Modus offen.
 * "geplant"-Stationen sind nie anklickbar — das prüft die Reiterleiste separat.
 */
export function tabFrei(
  nr: number,
  gruendlich: boolean,
  max: number,
  frei: ReadonlySet<number>,
  immerFrei = false
): boolean {
  return immerFrei || !gruendlich || nr <= max || frei.has(nr);
}
