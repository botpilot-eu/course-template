/*
 * Wo die Aufnahmen liegen, solange sie noch nicht als Zip abgegeben sind.
 *
 * Aufbau wie spur/runtime/store.ts: eine Schnittstelle, zwei Umsetzungen —
 * IndexedDB für den Ernstfall, ein Objekt im Arbeitsspeicher für alles, wo
 * IndexedDB fehlt oder streikt (privates Fenster, gesperrter Speicher, jsdom
 * im Test). Die Vertonung darf die App nie kaputt machen, also hat jeder
 * Fehlschlag hier einen Rückfall statt eines Wurfs.
 *
 * Drei Ablagen:
 *   szenen    — die ganze Szenenliste als ein Datensatz. Klein genug, und so
 *               ist Umsortieren ein einziger atomarer Schreibvorgang.
 *   dateien   — fertige Medien (Ton, Bilder), Schlüssel ist der Zip-Pfad.
 *   bloecke   — die Häppchen einer laufenden Tonaufnahme. MediaRecorder
 *               liefert alle paar Sekunden eins; sie landen sofort hier,
 *               damit ein Absturz mitten in der Szene nicht alles kostet.
 *               Am Ende macht verschmelzeBloecke() eine Datei daraus.
 *
 * Blobs werden bewusst als ArrayBuffer + MIME-Typ abgelegt, nicht als Blob:
 * Blob-Ablage in IndexedDB ist zwar in Chromium vorhanden, aber im Test
 * (fake-indexeddb) nicht verlässlich — und ein Puffer ist überall dasselbe.
 */
import type { Projekt, Szene } from './typen';
import { erzeugeStandardProjekt, STANDARD_PROJEKT_ID, STANDARD_PROJEKT_NAME } from './typen';

export interface Medienstueck {
  typ: string;
  daten: ArrayBuffer;
}

export interface Speicher {
  leseSzenen(): Promise<Szene[]>;
  schreibeSzenen(szenen: Szene[]): Promise<void>;
  leseProjekte(): Promise<Projekt[]>;
  schreibeProjekte(projekte: Projekt[]): Promise<void>;
  legeDatei(pfad: string, stueck: Medienstueck): Promise<void>;
  holeDatei(pfad: string): Promise<Medienstueck | undefined>;
  loescheDatei(pfad: string): Promise<void>;
  dateipfade(): Promise<string[]>;
  legeBlock(pfad: string, nr: number, daten: ArrayBuffer): Promise<void>;
  /* Fügt alle Blöcke zu pfad in der Reihenfolge ihrer Nummern zu einer Datei
   * zusammen, löscht die Blöcke und liefert die Größe in Bytes. */
  verschmelzeBloecke(pfad: string, typ: string): Promise<number>;
  verwirfBloecke(pfad: string): Promise<void>;
  leere(): Promise<void>;
  schliesse(): void;
}

export const VERTONUNG_DB = 'vertonung-uebung';
const SZENEN = 'szenen';
const DATEIEN = 'dateien';
const BLOECKE = 'bloecke';
const LISTE = 'liste';
const PROJEKTE = 'projekte';

function verbinde(stuecke: ArrayBuffer[]): ArrayBuffer {
  const gesamt = stuecke.reduce((s, b) => s + b.byteLength, 0);
  const aus = new Uint8Array(gesamt);
  let p = 0;
  for (const b of stuecke) {
    aus.set(new Uint8Array(b), p);
    p += b.byteLength;
  }
  return aus.buffer;
}

/* ---- Arbeitsspeicher: der immer verfügbare Rückfall ---- */

export function speicherImRam(): Speicher {
  let projekte: Projekt[] = [erzeugeStandardProjekt()];
  const dateien = new Map<string, Medienstueck>();
  const bloecke = new Map<string, Map<number, ArrayBuffer>>();

  return {
    async leseProjekte() {
      if (projekte.length === 0) {
        projekte = [erzeugeStandardProjekt()];
      }
      return projekte;
    },
    async schreibeProjekte(neu) {
      projekte = neu.length > 0 ? neu : [erzeugeStandardProjekt()];
    },
    async leseSzenen() {
      const p = await this.leseProjekte();
      return p[0]?.szenen ?? [];
    },
    async schreibeSzenen(neu) {
      const p = await this.leseProjekte();
      if (p.length === 0) {
        projekte = [{ id: STANDARD_PROJEKT_ID, name: STANDARD_PROJEKT_NAME, szenen: neu }];
      } else {
        p[0].szenen = neu;
        projekte = [...p];
      }
    },
    async legeDatei(pfad, stueck) {
      dateien.set(pfad, stueck);
    },
    async holeDatei(pfad) {
      return dateien.get(pfad);
    },
    async loescheDatei(pfad) {
      dateien.delete(pfad);
    },
    async dateipfade() {
      return [...dateien.keys()];
    },
    async legeBlock(pfad, nr, daten) {
      let fach = bloecke.get(pfad);
      if (!fach) {
        fach = new Map();
        bloecke.set(pfad, fach);
      }
      fach.set(nr, daten);
    },
    async verschmelzeBloecke(pfad, typ) {
      const fach = bloecke.get(pfad);
      const sortiert = fach ? [...fach.entries()].sort((a, b) => a[0] - b[0]).map(([, d]) => d) : [];
      const daten = verbinde(sortiert);
      dateien.set(pfad, { typ, daten });
      bloecke.delete(pfad);
      return daten.byteLength;
    },
    async verwirfBloecke(pfad) {
      bloecke.delete(pfad);
    },
    async leere() {
      projekte = [erzeugeStandardProjekt()];
      dateien.clear();
      bloecke.clear();
    },
    schliesse() {
      /* nichts zu schließen */
    },
  };
}

/* ---- IndexedDB ---- */

function alsVersprechen<T>(anfrage: IDBRequest<T>): Promise<T> {
  return new Promise((erfuellt, verworfen) => {
    anfrage.onsuccess = () => erfuellt(anfrage.result);
    anfrage.onerror = () => verworfen(anfrage.error);
  });
}

function abgeschlossen(t: IDBTransaction): Promise<void> {
  return new Promise((erfuellt, verworfen) => {
    t.oncomplete = () => erfuellt();
    t.onerror = () => verworfen(t.error);
    t.onabort = () => verworfen(t.error);
  });
}

export function oeffneIndexedDb(name = VERTONUNG_DB): Promise<Speicher> {
  return new Promise((erfuellt, verworfen) => {
    if (typeof indexedDB === 'undefined') {
      verworfen(new Error('kein IndexedDB'));
      return;
    }
    const anfrage = indexedDB.open(name, 1);
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result;
      if (!db.objectStoreNames.contains(SZENEN)) db.createObjectStore(SZENEN);
      if (!db.objectStoreNames.contains(DATEIEN)) db.createObjectStore(DATEIEN);
      if (!db.objectStoreNames.contains(BLOECKE)) db.createObjectStore(BLOECKE);
    };
    anfrage.onerror = () => verworfen(anfrage.error);
    anfrage.onsuccess = () => erfuellt(bauePersistent(anfrage.result));
  });
}

function bauePersistent(db: IDBDatabase): Speicher {
  let geschlossen = false;
  const lesen = (laden: string) => {
    if (geschlossen) return null;
    try {
      return db.transaction(laden, 'readonly').objectStore(laden);
    } catch {
      return null;
    }
  };
  const schreiben = (laden: string) => {
    if (geschlossen) return null;
    try {
      return db.transaction(laden, 'readwrite').objectStore(laden);
    } catch {
      return null;
    }
  };
  /* Blockschlüssel als Zeichenkette statt zusammengesetztem Schlüssel: so
   * bleibt der Bereichsschlüssel eine simple Präfixsuche, die jede
   * IndexedDB-Umsetzung gleich behandelt. Die Nummer ist gepolstert, damit
   * die lexikografische Reihenfolge der numerischen entspricht.
   *
   * Trenner und Obergrenze stehen als Escape da, nicht als Zeichen: wörtlich
   * geschrieben machen sie die Datei für git zur Binärdatei und damit im
   * Diff unlesbar. U+0000 trennt, weil kein Pfadzeichen darunter sortiert;
   * U+FFFF schließt den Bereich nach oben ab. */
  const TRENNER = '\u0000';
  const ENDE_ALLER_ZEICHEN = '\uFFFF';
  const blockSchluessel = (pfad: string, nr: number) => `${pfad}${TRENNER}${String(nr).padStart(9, '0')}`;
  const blockBereich = (pfad: string) =>
    IDBKeyRange.bound(`${pfad}${TRENNER}`, `${pfad}${TRENNER}${ENDE_ALLER_ZEICHEN}`);

  return {
    async leseProjekte() {
      const laden = lesen(SZENEN);
      if (!laden) return [erzeugeStandardProjekt()];
      const roh = await alsVersprechen(laden.get(PROJEKTE));
      if (Array.isArray(roh) && roh.length > 0) {
        return roh as Projekt[];
      }
      const legacy = await alsVersprechen(laden.get(LISTE));
      if (Array.isArray(legacy)) {
        return [{ id: STANDARD_PROJEKT_ID, name: STANDARD_PROJEKT_NAME, szenen: legacy as Szene[] }];
      }
      return [erzeugeStandardProjekt()];
    },
    async schreibeProjekte(projekte) {
      const laden = schreiben(SZENEN);
      if (!laden) return;
      const gueltig = projekte.length > 0 ? projekte : [erzeugeStandardProjekt()];
      laden.put(gueltig, PROJEKTE);
      laden.put(gueltig[0].szenen, LISTE);
      await abgeschlossen(laden.transaction);
    },
    async leseSzenen() {
      const p = await this.leseProjekte();
      return p[0]?.szenen ?? [];
    },
    async schreibeSzenen(szenen) {
      const p = await this.leseProjekte();
      if (p.length === 0) {
        await this.schreibeProjekte([{ id: STANDARD_PROJEKT_ID, name: STANDARD_PROJEKT_NAME, szenen }]);
      } else {
        p[0].szenen = szenen;
        await this.schreibeProjekte(p);
      }
    },
    async legeDatei(pfad, stueck) {
      const laden = schreiben(DATEIEN);
      if (!laden) return;
      laden.put(stueck, pfad);
      await abgeschlossen(laden.transaction);
    },
    async holeDatei(pfad) {
      const laden = lesen(DATEIEN);
      if (!laden) return undefined;
      return (await alsVersprechen(laden.get(pfad))) as Medienstueck | undefined;
    },
    async loescheDatei(pfad) {
      const laden = schreiben(DATEIEN);
      if (!laden) return;
      laden.delete(pfad);
      await abgeschlossen(laden.transaction);
    },
    async dateipfade() {
      const laden = lesen(DATEIEN);
      if (!laden) return [];
      return (await alsVersprechen(laden.getAllKeys())) as string[];
    },
    async legeBlock(pfad, nr, daten) {
      const laden = schreiben(BLOECKE);
      if (!laden) return;
      laden.put(daten, blockSchluessel(pfad, nr));
      await abgeschlossen(laden.transaction);
    },
    async verschmelzeBloecke(pfad, typ) {
      const lesLaden = lesen(BLOECKE);
      if (!lesLaden) return 0;
      const stuecke = (await alsVersprechen(lesLaden.getAll(blockBereich(pfad)))) as ArrayBuffer[];
      const daten = verbinde(stuecke);
      const laden = schreiben(DATEIEN);
      if (laden) {
        laden.put({ typ, daten }, pfad);
        await abgeschlossen(laden.transaction);
      }
      const weg = schreiben(BLOECKE);
      if (weg) {
        weg.delete(blockBereich(pfad));
        await abgeschlossen(weg.transaction);
      }
      return daten.byteLength;
    },
    async verwirfBloecke(pfad) {
      const laden = schreiben(BLOECKE);
      if (!laden) return;
      laden.delete(blockBereich(pfad));
      await abgeschlossen(laden.transaction);
    },
    async leere() {
      if (geschlossen) return;
      try {
        const t = db.transaction([SZENEN, DATEIEN, BLOECKE], 'readwrite');
        t.objectStore(SZENEN).clear();
        t.objectStore(DATEIEN).clear();
        t.objectStore(BLOECKE).clear();
        await abgeschlossen(t);
      } catch {}
    },
    schliesse() {
      geschlossen = true;
      try {
        db.close();
      } catch {}
    },
  };
}

/*
 * Der Weg, den die Oberfläche nimmt: IndexedDB versuchen, bei jedem Problem
 * still in den Arbeitsspeicher ausweichen. Eine Aufnahme, die den Reload
 * nicht übersteht, ist immer noch besser als eine, die gar nicht startet.
 */
export async function erzeugeSpeicher(name = VERTONUNG_DB): Promise<Speicher> {
  try {
    return await oeffneIndexedDb(name);
  } catch {
    return speicherImRam();
  }
}
