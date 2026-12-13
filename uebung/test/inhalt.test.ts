/*
 * Trägt der Content-Baum? Importiert genau das, was auch main.tsx importiert
 * (../src/inhalt, ../src/bloecke) — jeder Fehler in den Inhaltsdateien
 * (fehlender Textschlüssel, kaputter Dateiverweis, Station nicht in
 * stationen: …) wirft schon beim Import, und der Test meldet ihn mit Datei
 * und Grund.
 *
 * Die Prüfungen sind bewusst allgemein gehalten: Wer Übungen oder Stationen
 * hinzufügt, umbenennt oder löscht, muss diesen Test nicht anpassen.
 */
import { describe, expect, it } from 'vitest';
import '../src/inhalt';
import '../src/bloecke';
import { inhalt } from '@platform/inhalt/lade';
import { findeCustomBlock } from '@platform/bloecke/blockRegistry';
import type { Block, Tab } from '@platform/inhalt/schema';

function bloeckeAus(tab: Tab): Block[] {
  return [...tab.werk.links, ...tab.werk.rechts, ...tab.werk.voll];
}

describe('Content-Baum', () => {
  it('lädt mindestens eine Übung', () => {
    expect(Object.keys(inhalt.uebungen).length).toBeGreaterThan(0);
  });

  it('die Übersicht verweist nur auf existierende Übungen', () => {
    for (const eintrag of inhalt.uebersicht.kette) {
      if (eintrag.uebung)
        expect(inhalt.uebungen[eintrag.uebung], `uebersicht.yaml: Übung "${eintrag.uebung}" gibt es nicht`).toBeDefined();
    }
  });

  it('jede Übung steht in der Kette der Übersicht', () => {
    const verlinkt = new Set(inhalt.uebersicht.kette.map((e) => e.uebung));
    for (const id of Object.keys(inhalt.uebungen))
      expect(verlinkt.has(id), `Übung "${id}" fehlt in uebersicht.yaml unter kette:`).toBe(true);
  });

  it('jede custom:-Referenz zeigt auf einen registrierten Baustein', () => {
    for (const [id, uebung] of Object.entries(inhalt.uebungen)) {
      const dir = inhalt.uebungsDirs[id];
      for (const [tabDir, tab] of Object.entries(uebung.tabs)) {
        for (const block of bloeckeAus(tab)) {
          if (!('custom' in block)) continue;
          expect(() => findeCustomBlock(dir, block.custom), `${dir}/${tabDir}: custom "${block.custom}"`).not.toThrow();
        }
      }
    }
  });

  it('jedes Sprungziel (weiter/abzweig/direkteinstieg) existiert', () => {
    for (const [id, uebung] of Object.entries(inhalt.uebungen)) {
      const gueltig = new Set<string>([
        ...uebung.stationen.filter((s) => s.dir !== undefined).map((s) => `station-${s.nr}`),
        ...uebung.kapitel.map((k) => `kapitel-${k.nr}`),
        ...(uebung.buch !== undefined ? ['buch'] : []),
        ...(uebung.sortierbrett !== undefined ? ['sortierbrett'] : []),
      ]);
      const ziele: [string, string][] = uebung.direkteinstieg.map((d) => ['uebung.yaml', d.ziel]);
      for (const [tabDir, tab] of Object.entries(uebung.tabs)) {
        for (const block of bloeckeAus(tab)) {
          if ('weiter' in block && block.weiter.ziel !== undefined) ziele.push([tabDir, block.weiter.ziel]);
          if ('abzweig' in block) ziele.push([tabDir, block.abzweig.ziel]);
        }
      }
      for (const [wo, ziel] of ziele)
        expect(gueltig.has(ziel), `${inhalt.uebungsDirs[id]}/${wo}: Ziel "${ziel}" gibt es nicht`).toBe(true);
    }
  });

  it('das Sortierbrett jeder Übung deklariert nur Fächer, die eine Karte auch benutzt', () => {
    for (const [id, uebung] of Object.entries(inhalt.uebungen)) {
      if (!uebung.sortierbrett) continue;
      const benutzt = new Set(uebung.sortierbrett.karten.map((k) => k.a));
      for (const fach of uebung.sortierbrett.faecher)
        expect(benutzt.has(fach.id), `${id}: Fach "${fach.id}" ohne Karte`).toBe(true);
    }
  });
});
