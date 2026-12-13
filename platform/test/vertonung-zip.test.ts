/*
 * Der eigene Zip-Schreiber/Leser ist die eine Stelle, an der die Vertonung
 * ein fremdes Dateiformat exakt treffen muss — hier wird geprüft, dass ein
 * gepacktes Archiv sich selbst wieder liest, dass ein von außen (mit
 * Deflate) gepacktes Archiv gelesen wird, und dass kaputte Eingaben eine
 * lesbare Meldung geben statt still Unsinn zu liefern.
 */
import { describe, expect, it } from 'vitest';
import { crc32, entpackeZip, packeZip } from '@modul/vertonung/zip';
import { VertonungsFehler } from '@modul/vertonung/typen';

function bytes(...werte: number[]): Uint8Array {
  return new Uint8Array(werte);
}

function text(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

async function deflate(daten: Uint8Array): Promise<Uint8Array> {
  const strom = new Response(daten as BodyInit).body!.pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(strom).arrayBuffer());
}

describe('CRC-32', () => {
  it('trifft den bekannten Wert für "123456789"', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
  });

  it('ist für leere Daten 0', () => {
    expect(crc32(new Uint8Array(0))).toBe(0);
  });
});

describe('Zip-Rundlauf', () => {
  it('gibt jeden Eintrag unverändert zurück, auch binären', () => {
    const ton = new Uint8Array(5000);
    for (let i = 0; i < ton.length; i++) ton[i] = (i * 31) % 256;

    const archiv = packeZip([
      { name: 'steuerung.json', daten: text('{"vertonung":1}') },
      { name: 'szene-1/ton.webm', daten: ton },
      { name: 'szene-1/leer.bin', daten: new Uint8Array(0) },
    ]);

    return entpackeZip(archiv).then((gelesen) => {
      expect([...gelesen.keys()]).toEqual(['steuerung.json', 'szene-1/ton.webm', 'szene-1/leer.bin']);
      expect(new TextDecoder().decode(gelesen.get('steuerung.json')!)).toBe('{"vertonung":1}');
      expect(gelesen.get('szene-1/ton.webm')).toEqual(ton);
      expect(gelesen.get('szene-1/leer.bin')!.length).toBe(0);
    });
  });

  it('überlebt Umlaute im Dateinamen', async () => {
    const archiv = packeZip([{ name: 'szene-1/größe-prüfung.png', daten: bytes(1, 2, 3) }]);
    const gelesen = await entpackeZip(archiv);
    expect(gelesen.get('szene-1/größe-prüfung.png')).toEqual(bytes(1, 2, 3));
  });

  it('packt ohne Kompression, damit bereits komprimierter Ton nicht wächst', async () => {
    const daten = new Uint8Array(1024);
    const archiv = packeZip([{ name: 'a', daten }]);
    /* 30 lokaler Kopf + 1 Name + 1024 + 46 zentraler Kopf + 1 Name + 22 Ende */
    expect(archiv.length).toBe(30 + 1 + 1024 + 46 + 1 + 22);
  });

  it('erträgt ein leeres Archiv', async () => {
    expect(await entpackeZip(packeZip([]))).toEqual(new Map());
  });
});

describe('Zip von außen', () => {
  it('liest einen mit Deflate gepackten Eintrag', async () => {
    /* So sieht ein Archiv aus, das jemand nach der Tonnachbearbeitung mit
     * einem gewöhnlichen Packprogramm neu gepackt hat. */
    const inhalt = text('x'.repeat(2000));
    const gepackt = await deflate(inhalt);
    expect(gepackt.length).toBeLessThan(inhalt.length);

    const roh = packeZip([{ name: 'ton.webm', daten: gepackt }]);
    /* Methode im lokalen und im zentralen Kopf auf 8 stellen und die
     * unkomprimierte Größe eintragen — der Rest des Archivs stimmt schon. */
    const sicht = new DataView(roh.buffer);
    sicht.setUint16(8, 8, true);
    sicht.setUint32(22, inhalt.length, true);
    const zentral = 30 + 'ton.webm'.length + gepackt.length;
    sicht.setUint16(zentral + 10, 8, true);
    sicht.setUint32(zentral + 24, inhalt.length, true);

    const gelesen = await entpackeZip(roh);
    expect(new TextDecoder().decode(gelesen.get('ton.webm')!)).toBe('x'.repeat(2000));
  });

  it('überspringt Verzeichniseinträge', async () => {
    const archiv = packeZip([
      { name: 'szene-1/', daten: new Uint8Array(0) },
      { name: 'szene-1/ton.webm', daten: bytes(9) },
    ]);
    const gelesen = await entpackeZip(archiv);
    expect([...gelesen.keys()]).toEqual(['szene-1/ton.webm']);
  });
});

describe('kaputte Eingaben', () => {
  it('meldet eine zu kurze Datei', async () => {
    await expect(entpackeZip(bytes(1, 2, 3))).rejects.toBeInstanceOf(VertonungsFehler);
  });

  it('meldet ein fehlendes Endverzeichnis', async () => {
    await expect(entpackeZip(new Uint8Array(200))).rejects.toBeInstanceOf(VertonungsFehler);
  });

  it('meldet ein beschädigtes Verzeichnis', async () => {
    const archiv = packeZip([{ name: 'a', daten: bytes(1) }]);
    /* Den Zeiger auf das zentrale Verzeichnis verbiegen. */
    new DataView(archiv.buffer).setUint32(archiv.length - 6, 3, true);
    await expect(entpackeZip(archiv)).rejects.toBeInstanceOf(VertonungsFehler);
  });
});
