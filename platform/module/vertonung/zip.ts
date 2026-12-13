/*
 * Ein kleiner Zip-Schreiber und -Leser, ohne Abhängigkeit.
 *
 * Warum nicht jszip/fflate: docs/architecture.md verspricht eine vollständig
 * selbsttragende dist ohne Runtime-Fetch, und spur/ hält vor, dass ein
 * abgeschlossenes Teilproblem hier lieber in 200 Zeilen selbst gelöst wird
 * als mit einer Abhängigkeit. Das Problem ist auch klein: geschrieben wird
 * ausschließlich *stored* (Methode 0), weil der Inhalt — Opus-Ton und
 * PNG/JPG-Bilder — bereits komprimiert ist; Deflate würde ihn nur größer
 * machen. Gelesen wird zusätzlich *deflate* (Methode 8), weil vertonung.md
 * externe Nachbearbeitung vorsieht: wer den Ton in einem anderen Programm
 * schneidet und das Zip mit einem gewöhnlichen Packprogramm neu packt,
 * liefert Deflate zurück. Dafür genügt das native DecompressionStream
 * (Chromium und Node ≥ 18) — immer noch keine Abhängigkeit.
 *
 * Nicht unterstützt: ZIP64, Verschlüsselung, mehrteilige Archive. Oberhalb
 * von 4 GB bricht das Packen mit einer lesbaren Meldung ab, statt still ein
 * kaputtes Archiv zu schreiben.
 */
import { VertonungsFehler } from './typen';

export interface ZipEintrag {
  name: string;
  daten: Uint8Array;
}

const SIG_LOKAL = 0x04034b50;
const SIG_ZENTRAL = 0x02014b50;
const SIG_ENDE = 0x06054b50;
const KOPF_LOKAL = 30;
const KOPF_ZENTRAL = 46;
const KOPF_ENDE = 22;
const GRENZE = 0xffffffff;

/* ---- CRC-32 (die einzige Rechnerei, die Zip wirklich verlangt) ---- */

let tabelle: Uint32Array | null = null;

function crcTabelle(): Uint32Array {
  if (tabelle) return tabelle;
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  tabelle = t;
  return t;
}

export function crc32(daten: Uint8Array): number {
  const t = crcTabelle();
  let c = 0xffffffff;
  for (let i = 0; i < daten.length; i++) c = t[(c ^ daten[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ---- Packen ---- */

/* DOS-Zeitstempel: Sekunden in Zweierschritten, Jahr ab 1980. Vor 1980
 * gibt es kein gültiges DOS-Datum — dann bleibt es beim 1.1.1980. */
function dosZeit(d: Date): { zeit: number; datum: number } {
  const jahr = d.getFullYear();
  if (jahr < 1980) return { zeit: 0, datum: (1 << 5) | 1 };
  return {
    zeit: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    datum: ((jahr - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export function packeZip(eintraege: ZipEintrag[], jetzt = new Date()): Uint8Array {
  const kodierer = new TextEncoder();
  const { zeit, datum } = dosZeit(jetzt);
  const vorbereitet = eintraege.map((e) => {
    const name = kodierer.encode(e.name);
    if (e.daten.length > GRENZE)
      throw new VertonungsFehler(`Die Datei "${e.name}" ist größer als 4 GB — das Zip-Format ohne ZIP64 kann sie nicht aufnehmen.`);
    return { name, daten: e.daten, crc: crc32(e.daten), offset: 0 };
  });

  const gesamt =
    vorbereitet.reduce((s, v) => s + KOPF_LOKAL + v.name.length + v.daten.length + KOPF_ZENTRAL + v.name.length, 0) +
    KOPF_ENDE;
  if (gesamt > GRENZE)
    throw new VertonungsFehler('Das Archiv wäre größer als 4 GB — bitte Szenen einzeln exportieren.');

  const aus = new Uint8Array(gesamt);
  const sicht = new DataView(aus.buffer);
  let p = 0;

  for (const v of vorbereitet) {
    v.offset = p;
    sicht.setUint32(p, SIG_LOKAL, true);
    sicht.setUint16(p + 4, 20, true); // benötigte Version
    sicht.setUint16(p + 6, 0x0800, true); // Bit 11: Dateiname ist UTF-8
    sicht.setUint16(p + 8, 0, true); // Methode 0 = stored
    sicht.setUint16(p + 10, zeit, true);
    sicht.setUint16(p + 12, datum, true);
    sicht.setUint32(p + 14, v.crc, true);
    sicht.setUint32(p + 18, v.daten.length, true);
    sicht.setUint32(p + 22, v.daten.length, true);
    sicht.setUint16(p + 26, v.name.length, true);
    sicht.setUint16(p + 28, 0, true); // kein Extrafeld
    p += KOPF_LOKAL;
    aus.set(v.name, p);
    p += v.name.length;
    aus.set(v.daten, p);
    p += v.daten.length;
  }

  const zentralAb = p;
  for (const v of vorbereitet) {
    sicht.setUint32(p, SIG_ZENTRAL, true);
    sicht.setUint16(p + 4, 20, true); // erzeugende Version
    sicht.setUint16(p + 6, 20, true); // benötigte Version
    sicht.setUint16(p + 8, 0x0800, true);
    sicht.setUint16(p + 10, 0, true);
    sicht.setUint16(p + 12, zeit, true);
    sicht.setUint16(p + 14, datum, true);
    sicht.setUint32(p + 16, v.crc, true);
    sicht.setUint32(p + 20, v.daten.length, true);
    sicht.setUint32(p + 24, v.daten.length, true);
    sicht.setUint16(p + 28, v.name.length, true);
    sicht.setUint16(p + 30, 0, true); // Extrafeld
    sicht.setUint16(p + 32, 0, true); // Kommentar
    sicht.setUint16(p + 34, 0, true); // Startdiskette
    sicht.setUint16(p + 36, 0, true); // interne Attribute
    sicht.setUint32(p + 38, 0, true); // externe Attribute
    sicht.setUint32(p + 42, v.offset, true);
    p += KOPF_ZENTRAL;
    aus.set(v.name, p);
    p += v.name.length;
  }

  sicht.setUint32(p, SIG_ENDE, true);
  sicht.setUint16(p + 4, 0, true);
  sicht.setUint16(p + 6, 0, true);
  sicht.setUint16(p + 8, vorbereitet.length, true);
  sicht.setUint16(p + 10, vorbereitet.length, true);
  sicht.setUint32(p + 12, p - zentralAb, true);
  sicht.setUint32(p + 16, zentralAb, true);
  sicht.setUint16(p + 20, 0, true);

  return aus;
}

/* ---- Entpacken ---- */

function findeEnde(sicht: DataView): number {
  /* Das Endverzeichnis steht am Schluss, kann aber bis zu 64 KB Kommentar
   * hinter sich haben — also von hinten suchen, nicht von vorn. */
  const min = Math.max(0, sicht.byteLength - (KOPF_ENDE + 0xffff));
  for (let p = sicht.byteLength - KOPF_ENDE; p >= min; p--) {
    if (sicht.getUint32(p, true) === SIG_ENDE) return p;
  }
  throw new VertonungsFehler('Das ist keine Zip-Datei (das Endverzeichnis fehlt).');
}

async function blase(daten: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined')
    throw new VertonungsFehler('Dieser Browser kann keine komprimierten Zip-Einträge lesen.');
  /* Response statt Blob.stream() als Quelle: jsdom kennt Blob.stream() nicht,
   * Response gibt es in Chromium wie in Node — der Test läuft damit denselben
   * Weg wie der Browser. */
  const quelle = new Response(daten as BodyInit).body;
  if (!quelle) throw new VertonungsFehler('Dieser Browser kann keine komprimierten Zip-Einträge lesen.');
  const strom = quelle.pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(strom).arrayBuffer());
}

/*
 * Liefert die Einträge in der Reihenfolge des zentralen Verzeichnisses.
 * Verzeichniseinträge (Name endet auf "/") werden übersprungen — manche
 * Packprogramme legen sie an, für uns sind sie leer und ohne Bedeutung.
 */
export async function entpackeZip(roh: ArrayBuffer | Uint8Array): Promise<Map<string, Uint8Array>> {
  const alles = roh instanceof Uint8Array ? roh : new Uint8Array(roh);
  if (alles.length < KOPF_ENDE) throw new VertonungsFehler('Das ist keine Zip-Datei (sie ist zu kurz).');
  const sicht = new DataView(alles.buffer, alles.byteOffset, alles.byteLength);
  const ende = findeEnde(sicht);
  const anzahl = sicht.getUint16(ende + 10, true);
  let p = sicht.getUint32(ende + 16, true);

  const dekodierer = new TextDecoder();
  const aus = new Map<string, Uint8Array>();

  for (let i = 0; i < anzahl; i++) {
    if (p + KOPF_ZENTRAL > alles.length || sicht.getUint32(p, true) !== SIG_ZENTRAL)
      throw new VertonungsFehler('Das Zip-Verzeichnis ist beschädigt.');
    const methode = sicht.getUint16(p + 10, true);
    const komprimiert = sicht.getUint32(p + 20, true);
    const namenLaenge = sicht.getUint16(p + 28, true);
    const extraLaenge = sicht.getUint16(p + 30, true);
    const kommentarLaenge = sicht.getUint16(p + 32, true);
    const lokal = sicht.getUint32(p + 42, true);
    const name = dekodierer.decode(alles.subarray(p + KOPF_ZENTRAL, p + KOPF_ZENTRAL + namenLaenge));
    p += KOPF_ZENTRAL + namenLaenge + extraLaenge + kommentarLaenge;

    if (name.endsWith('/')) continue;

    if (lokal + KOPF_LOKAL > alles.length || sicht.getUint32(lokal, true) !== SIG_LOKAL)
      throw new VertonungsFehler(`Der Eintrag "${name}" ist beschädigt.`);
    /* Die Längen im lokalen Kopf dürfen von denen im Verzeichnis abweichen —
     * hier zählt der lokale Kopf, denn er bestimmt, wo die Daten beginnen. */
    const lokalName = sicht.getUint16(lokal + 26, true);
    const lokalExtra = sicht.getUint16(lokal + 28, true);
    const ab = lokal + KOPF_LOKAL + lokalName + lokalExtra;
    const roheDaten = alles.subarray(ab, ab + komprimiert);

    if (methode === 0) aus.set(name, roheDaten);
    else if (methode === 8) aus.set(name, await blase(roheDaten));
    else throw new VertonungsFehler(`Der Eintrag "${name}" benutzt ein unbekanntes Packverfahren (${methode}).`);
  }

  return aus;
}
