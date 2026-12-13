/*
 * Ein Vertrag, gegen beide Umsetzungen gefahren: was für den
 * Arbeitsspeicher-Rückfall gilt, muss auch für IndexedDB gelten. Muster:
 * test/spur-store.test.ts.
 */
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { oeffneIndexedDb, speicherImRam, type Speicher } from '@modul/vertonung/speicher';
import type { Szene } from '@modul/vertonung/typen';

let zaehler = 0;

function szene(id: string): Szene {
  return {
    id,
    name: `Szene ${id}`,
    dauerMs: 1000,
    start: {
      hash: '#/A/1',
      sprache: 'de',
      seed: 42,
      fenster: { breite: 1440, hoehe: 900 },
      speicher: { 'modern-fortschritt-A': '{}' },
    },
    audio: `${id}/ton.webm`,
    ereignisse: [{ ms: 100, art: 'klick', ziel: 'button.knopf', beschriftung: 'Weiter' }],
    zeiger: { abstandMs: 40, punkte: [[10, 20]] },
    medien: [],
  };
}

function puffer(...werte: number[]): ArrayBuffer {
  return new Uint8Array(werte).buffer;
}

function bytes(b: ArrayBuffer): number[] {
  return [...new Uint8Array(b)];
}

describe.each([
  ['Arbeitsspeicher', async () => speicherImRam()],
  ['IndexedDB', async () => oeffneIndexedDb(`vertonung-test-${++zaehler}`)],
])('Speicher (%s)', (_name, baue) => {
  let s: Speicher;

  afterEach(() => {
    s?.schliesse();
  });

  it('liefert ohne Inhalt eine leere Szenenliste', async () => {
    s = await baue();
    expect(await s.leseSzenen()).toEqual([]);
  });

  it('behält Szenen samt Reihenfolge', async () => {
    s = await baue();
    await s.schreibeSzenen([szene('szene-1'), szene('szene-2')]);
    expect((await s.leseSzenen()).map((z) => z.id)).toEqual(['szene-1', 'szene-2']);

    const getauscht = (await s.leseSzenen()).reverse();
    await s.schreibeSzenen(getauscht);
    expect((await s.leseSzenen()).map((z) => z.id)).toEqual(['szene-2', 'szene-1']);
  });

  it('gibt Dateien unverändert zurück und kennt ihre Pfade', async () => {
    s = await baue();
    await s.legeDatei('szene-1/ton.webm', { typ: 'audio/webm', daten: puffer(1, 2, 3) });
    await s.legeDatei('szene-1/folie.png', { typ: 'image/png', daten: puffer(9) });

    const ton = await s.holeDatei('szene-1/ton.webm');
    expect(ton?.typ).toBe('audio/webm');
    expect(bytes(ton!.daten)).toEqual([1, 2, 3]);
    expect((await s.dateipfade()).sort()).toEqual(['szene-1/folie.png', 'szene-1/ton.webm']);

    await s.loescheDatei('szene-1/folie.png');
    expect(await s.holeDatei('szene-1/folie.png')).toBeUndefined();
    expect(await s.dateipfade()).toEqual(['szene-1/ton.webm']);
  });

  it('fügt Tonblöcke in Nummernreihenfolge zu einer Datei zusammen', async () => {
    s = await baue();
    /* Absichtlich verdreht eingelegt — die Nummer entscheidet, nicht die
     * Reihenfolge der Schreibvorgänge. */
    await s.legeBlock('szene-1/ton.webm', 2, puffer(30));
    await s.legeBlock('szene-1/ton.webm', 0, puffer(10, 11));
    await s.legeBlock('szene-1/ton.webm', 1, puffer(20));

    const groesse = await s.verschmelzeBloecke('szene-1/ton.webm', 'audio/webm');
    expect(groesse).toBe(4);
    const datei = await s.holeDatei('szene-1/ton.webm');
    expect(bytes(datei!.daten)).toEqual([10, 11, 20, 30]);
    expect(datei!.typ).toBe('audio/webm');
  });

  it('hält Blöcke verschiedener Szenen auseinander', async () => {
    s = await baue();
    await s.legeBlock('szene-1/ton.webm', 0, puffer(1));
    await s.legeBlock('szene-10/ton.webm', 0, puffer(2));

    await s.verschmelzeBloecke('szene-1/ton.webm', 'audio/webm');
    expect(bytes((await s.holeDatei('szene-1/ton.webm'))!.daten)).toEqual([1]);

    await s.verschmelzeBloecke('szene-10/ton.webm', 'audio/webm');
    expect(bytes((await s.holeDatei('szene-10/ton.webm'))!.daten)).toEqual([2]);
  });

  it('wirft Blöcke einer abgebrochenen Aufnahme weg', async () => {
    s = await baue();
    await s.legeBlock('szene-1/ton.webm', 0, puffer(1));
    await s.verwirfBloecke('szene-1/ton.webm');
    expect(await s.verschmelzeBloecke('szene-1/ton.webm', 'audio/webm')).toBe(0);
  });

  it('speichert und liest mehrere Projekte', async () => {
    s = await baue();
    const p1 = { id: 'standard', name: 'Standard', szenen: [szene('s-1')] };
    const p2 = { id: 'p-2', name: 'Projekt 2', szenen: [szene('s-2')] };
    await s.schreibeProjekte([p1, p2]);

    const gelesen = await s.leseProjekte();
    expect(gelesen).toHaveLength(2);
    expect(gelesen[0].name).toBe('Standard');
    expect(gelesen[0].szenen[0].id).toBe('s-1');
    expect(gelesen[1].name).toBe('Projekt 2');
    expect(gelesen[1].szenen[0].id).toBe('s-2');
  });
});
