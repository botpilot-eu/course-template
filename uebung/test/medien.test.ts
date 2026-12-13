/*
 * Jede bild:/ton:-Quelle im Content-Baum muss unter public/ wirklich
 * existieren — public/ wird von Vite unverändert kopiert, ohne
 * Build-Zeit-Prüfung (anders als datei:-Referenzen). Ohne diesen Test wäre
 * ein Tippfehler im Dateinamen erst ein 404 beim Studierenden.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '../src/inhalt';
import { inhalt } from '@platform/inhalt/lade';
import type { Block, Tab } from '@platform/inhalt/schema';

const PUBLIC = resolve(__dirname, '..', 'public');

/* Findet auch medien/…-Pfade, die in params: eines custom-Bausteins stecken
 * (z. B. beispiel/zaehler) — dort sind bild:/ton: nicht Teil
 * der validierten DSL, sondern frei formbare params. */
function medienPfadeRekursiv(wert: unknown, gefunden: string[]): void {
  if (typeof wert === 'string') {
    if (/^medien\/.+\.(png|jpe?g|svg|webp|gif|mp3|wav|ogg|m4a)$/.test(wert)) gefunden.push(wert);
    return;
  }
  if (Array.isArray(wert)) {
    for (const eintrag of wert) medienPfadeRekursiv(eintrag, gefunden);
    return;
  }
  if (wert && typeof wert === 'object') {
    for (const eintrag of Object.values(wert)) medienPfadeRekursiv(eintrag, gefunden);
  }
}

function medienQuellenAus(tab: Tab): string[] {
  const alle: Block[] = [...tab.werk.links, ...tab.werk.rechts, ...tab.werk.voll];
  const quellen: string[] = [];
  for (const b of alle) {
    if ('bild' in b) quellen.push(b.bild.quelle);
    if ('ton' in b) quellen.push(b.ton.quelle);
    if ('custom' in b) medienPfadeRekursiv(b.params, quellen);
  }
  return quellen;
}

describe('Medienquellen', () => {
  it('jede bild:/ton:-Quelle (auch in custom-params) existiert unter public/', () => {
    for (const [id, uebung] of Object.entries(inhalt.uebungen)) {
      for (const [tabDir, tab] of Object.entries(uebung.tabs)) {
        for (const quelle of medienQuellenAus(tab)) {
          const pfad = resolve(PUBLIC, quelle);
          expect(existsSync(pfad), `${id}/${tabDir}: "${quelle}" fehlt unter public/`).toBe(true);
        }
      }
    }
  });
});
