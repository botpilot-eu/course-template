/*
 * Die Abgabe: Szenen und Mediendateien in ein Zip und auf einer anderen
 * Maschine wieder heraus. Geprüft wird vor allem, was beim Dozenten schiefgehen
 * kann — ein fremdes Zip, das dieselben Szenenkennungen benutzt wie die
 * eigenen, und eine Steuerdatei, die nicht hält, was sie verspricht.
 */
import { describe, expect, it } from 'vitest';
import { baueZip, lesePaket, naechsteKennung, raeumeVerwaisteDateien, STEUERDATEI } from '@modul/vertonung/paket';
import { speicherImRam } from '@modul/vertonung/speicher';
import { entpackeZip, packeZip } from '@modul/vertonung/zip';
import { VertonungsFehler, type Szene } from '@modul/vertonung/typen';

function szene(id: string, teile: Partial<Szene> = {}): Szene {
  return {
    id,
    name: `Name von ${id}`,
    dauerMs: 5000,
    start: { hash: '#/A/1', sprache: 'de', seed: 3, fenster: { breite: 1440, hoehe: 900 }, speicher: {} },
    audio: `${id}/ton.webm`,
    ereignisse: [{ ms: 100, art: 'klick', marke: 'next', beschriftung: 'Weiter' }],
    zeiger: { abstandMs: 40, punkte: [[10, 10]] },
    medien: [{ abMs: 0, bisMs: 2000, datei: `${id}/bild-1.png`, art: 'voll' }],
    ...teile,
  };
}

function puffer(...werte: number[]): ArrayBuffer {
  return new Uint8Array(werte).buffer;
}

async function speicherMit(id: string) {
  const s = speicherImRam();
  await s.legeDatei(`${id}/ton.webm`, { typ: 'audio/webm', daten: puffer(1, 2, 3) });
  await s.legeDatei(`${id}/bild-1.png`, { typ: 'image/png', daten: puffer(9, 9) });
  return s;
}

describe('Export', () => {
  it('legt die Steuerdatei an die Wurzel und je Szene einen Ordner', async () => {
    const s = await speicherMit('szene-1');
    const zip = await baueZip([szene('szene-1')], s, 'modern-de');
    const inhalt = await entpackeZip(zip);
    expect([...inhalt.keys()].sort()).toEqual([STEUERDATEI, 'szene-1/bild-1.png', 'szene-1/ton.webm']);
  });

  it('schreibt ein Format, das sich selbst wieder liest', async () => {
    const s = await speicherMit('szene-1');
    const zip = await baueZip([szene('szene-1')], s, 'modern-de');
    const gelesen = await lesePaket(zip, speicherImRam(), []);
    expect(gelesen).toHaveLength(1);
    expect(gelesen[0].name).toBe('Name von szene-1');
    expect(gelesen[0].ereignisse[0].beschriftung).toBe('Weiter');
    expect(gelesen[0].zeiger.punkte).toEqual([[10, 10]]);
  });

  it('verweigert den Export nicht, wenn eine Datei fehlt — die Szene ist dann eben stumm', async () => {
    const zip = await baueZip([szene('szene-1')], speicherImRam(), 'modern-de');
    const inhalt = await entpackeZip(zip);
    expect([...inhalt.keys()]).toEqual([STEUERDATEI]);
  });
});

describe('Import', () => {
  it('hängt an, statt zu ersetzen', async () => {
    const zip = await baueZip([szene('szene-1')], await speicherMit('szene-1'), 'modern-de');
    const ziel = speicherImRam();
    const nach1 = await lesePaket(zip, ziel, [szene('szene-1')]);
    expect(nach1.map((z) => z.id)).toEqual(['szene-1', 'szene-2']);
  });

  it('lässt eine fremde szene-1 die eigene nicht überschreiben', async () => {
    const fremd = await baueZip([szene('szene-1')], await speicherMit('szene-1'), 'modern-de');
    const ziel = speicherImRam();
    await ziel.legeDatei('szene-1/ton.webm', { typ: 'audio/webm', daten: puffer(255) });

    const nachher = await lesePaket(fremd, ziel, [szene('szene-1')]);
    const neue = nachher[1];

    expect(neue.id).toBe('szene-2');
    expect(neue.audio).toBe('szene-2/ton.webm');
    expect(neue.medien[0].datei).toBe('szene-2/bild-1.png');
    /* Die eigene Aufnahme steht unangetastet da. */
    expect([...new Uint8Array((await ziel.holeDatei('szene-1/ton.webm'))!.daten)]).toEqual([255]);
    expect([...new Uint8Array((await ziel.holeDatei('szene-2/ton.webm'))!.daten)]).toEqual([1, 2, 3]);
  });

  it('vergibt Kennungen nach der höchsten, nicht nach der Anzahl', () => {
    expect(naechsteKennung([])).toBe('szene-1');
    expect(naechsteKennung([szene('szene-1'), szene('szene-3')])).toBe('szene-4');
  });

  it('erkennt den Dateityp an der Endung, damit der Ton auch nach externem Schnitt spielt', async () => {
    const eigen = szene('szene-1', { audio: 'szene-1/ton.mp3', medien: [] });
    const s = speicherImRam();
    await s.legeDatei('szene-1/ton.mp3', { typ: 'audio/mpeg', daten: puffer(7) });
    const zip = await baueZip([eigen], s, 'modern-de');

    const ziel = speicherImRam();
    await lesePaket(zip, ziel, []);
    expect((await ziel.holeDatei('szene-1/ton.mp3'))?.typ).toBe('audio/mpeg');
  });
});

describe('verwaiste Bilddaten', () => {
  it('behält ein Bild, solange ein zweiter Eintrag es zeigt', async () => {
    const s = speicherImRam();
    await s.legeDatei('szene-1/bild-1.png', { typ: 'image/png', daten: puffer(1) });
    /* Zwei Einträge, ein Bild — genau das erzeugt „Duplizieren". */
    const mitZwei = szene('szene-1', {
      audio: undefined,
      medien: [
        { id: 'a', datei: 'szene-1/bild-1.png', art: 'voll' },
        { id: 'b', datei: 'szene-1/bild-1.png', art: 'voll' },
      ],
    });

    const nachEinemLoeschen = { ...mitZwei, medien: [mitZwei.medien[1]] };
    expect(await raeumeVerwaisteDateien([nachEinemLoeschen], s)).toEqual([]);
    expect(await s.holeDatei('szene-1/bild-1.png')).toBeDefined();

    const nachBeiden = { ...mitZwei, medien: [] };
    expect(await raeumeVerwaisteDateien([nachBeiden], s)).toEqual(['szene-1/bild-1.png']);
    expect(await s.holeDatei('szene-1/bild-1.png')).toBeUndefined();
  });

  it('räumt auch die Tonspur einer gelöschten Szene weg', async () => {
    const s = await speicherMit('szene-1');
    expect((await raeumeVerwaisteDateien([], s)).sort()).toEqual(['szene-1/bild-1.png', 'szene-1/ton.webm']);
    expect(await s.dateipfade()).toEqual([]);
  });
});

describe('kaputte Abgaben', () => {
  const alsZip = (text: string) =>
    packeZip([{ name: STEUERDATEI, daten: new TextEncoder().encode(text) }]);

  it('meldet eine fehlende Steuerdatei', async () => {
    const zip = packeZip([{ name: 'szene-1/ton.webm', daten: new Uint8Array([1]) }]);
    await expect(lesePaket(zip, speicherImRam(), [])).rejects.toBeInstanceOf(VertonungsFehler);
  });

  it('meldet kaputtes JSON', async () => {
    await expect(lesePaket(alsZip('{kein json'), speicherImRam(), [])).rejects.toBeInstanceOf(VertonungsFehler);
  });

  it('meldet eine fremde Formatversion', async () => {
    await expect(
      lesePaket(alsZip('{"vertonung":99,"szenen":[]}'), speicherImRam(), [])
    ).rejects.toBeInstanceOf(VertonungsFehler);
  });

  it('meldet eine Szene ohne Pflichtangaben', async () => {
    await expect(
      lesePaket(alsZip('{"vertonung":1,"szenen":[{"id":"a","name":"b"}]}'), speicherImRam(), [])
    ).rejects.toBeInstanceOf(VertonungsFehler);
  });
});
