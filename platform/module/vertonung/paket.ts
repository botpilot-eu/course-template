/*
 * Die Abgabe: Szenen und ihre Mediendateien in ein Zip und zurück.
 *
 * Ein Format für beides — eine ganze Vertonung und eine einzelne Szene. Beim
 * Import werden Szenen angehängt, nie ersetzt: so lässt sich eine Szene, die
 * jemand anders aufgenommen hat, in die eigene Präsentation einsortieren, und
 * ein doppelt importiertes Zip zerstört nichts.
 *
 * Beim Import bekommt jede Szene eine frische Kennung und ihre Dateien einen
 * frischen Ordner — sonst überschriebe "szene-1/ton.webm" aus einem fremden
 * Zip die eigene erste Szene.
 */
import { erzeugeSpeicher, type Speicher } from './speicher';
import { VERTONUNG_FORMAT, VertonungsFehler, type Steuerdatei, type Szene } from './typen';
import { entpackeZip, packeZip, type ZipEintrag } from './zip';

export const STEUERDATEI = 'steuerung.json';

export function szenenOrdner(id: string): string {
  return `${id}/`;
}

/* Kennungen sind szene-1, szene-2 … — die nächste freie, nicht die nächste
 * Nummer nach der Anzahl (nach dem Löschen von Szene 2 gäbe es sonst zwei
 * "szene-3"). */
export function naechsteKennung(vorhandene: Szene[]): string {
  let hoechste = 0;
  for (const s of vorhandene) {
    const treffer = /^szene-(\d+)$/.exec(s.id);
    if (treffer) hoechste = Math.max(hoechste, Number(treffer[1]));
  }
  return `szene-${hoechste + 1}`;
}

function dateienEiner(szene: Szene): string[] {
  const aus = szene.audio ? [szene.audio] : [];
  for (const m of szene.medien) if (!aus.includes(m.datei)) aus.push(m.datei);
  return aus;
}

/*
 * Bilddaten überleben das Löschen eines Eintrags, solange ein anderer
 * Eintrag dieselbe Datei zeigt — seit dem Duplizieren teilen sich mehrere
 * Einträge ein Bild. Statt mitzuzählen wird nach jedem Löschen einmal
 * durchgesehen: was keine Szene mehr nennt, kommt weg. Das ist auch gegen
 * Reste aus abgebrochenen Aufnahmen robust.
 *
 * Liefert die Pfade, die entfernt wurden.
 */
export async function raeumeVerwaisteDateien(szenen: Szene[], speicher: Speicher): Promise<string[]> {
  const gebraucht = new Set(szenen.flatMap(dateienEiner));
  const weg = (await speicher.dateipfade()).filter((p) => !gebraucht.has(p));
  for (const pfad of weg) await speicher.loescheDatei(pfad);
  return weg;
}

/* ---- Export ---- */

export async function baueZip(szenen: Szene[], speicher: Speicher, build: string): Promise<Uint8Array> {
  const steuerung: Steuerdatei = {
    vertonung: VERTONUNG_FORMAT,
    erstellt: new Date().toISOString(),
    app: 'uebung-modern',
    build,
    szenen,
  };

  const eintraege: ZipEintrag[] = [
    { name: STEUERDATEI, daten: new TextEncoder().encode(JSON.stringify(steuerung, null, 2)) },
  ];

  for (const szene of szenen) {
    for (const pfad of dateienEiner(szene)) {
      const stueck = await speicher.holeDatei(pfad);
      /* Eine fehlende Datei ist kein Grund, den Export zu verweigern — die
       * Szene ist dann eben stumm oder ohne Folie, und das sieht man sofort. */
      if (stueck) eintraege.push({ name: pfad, daten: new Uint8Array(stueck.daten) });
    }
  }

  return packeZip(eintraege);
}

/* ---- Import ---- */

function pruefe(roh: unknown): Steuerdatei {
  if (typeof roh !== 'object' || roh === null) throw new VertonungsFehler('Die Steuerdatei ist keine gültige JSON-Struktur.');
  const d = roh as Partial<Steuerdatei>;
  if (d.vertonung !== VERTONUNG_FORMAT)
    throw new VertonungsFehler(`Diese Datei hat das Format ${String(d.vertonung)}, erwartet wird ${VERTONUNG_FORMAT}.`);
  if (!Array.isArray(d.szenen)) throw new VertonungsFehler('Die Steuerdatei enthält keine Szenenliste.');
  for (const s of d.szenen) {
    if (typeof s?.id !== 'string' || typeof s?.name !== 'string')
      throw new VertonungsFehler('Eine Szene in der Steuerdatei hat weder Kennung noch Namen.');
    if (!Array.isArray(s.ereignisse) || !Array.isArray(s.medien) || typeof s.start !== 'object')
      throw new VertonungsFehler(`Der Szene „${s.name}" fehlen Pflichtangaben.`);
    if (typeof s.zeiger !== 'object' || !Array.isArray(s.zeiger?.punkte))
      throw new VertonungsFehler(`Der Szene „${s.name}" fehlt die Zeigerbahn.`);
  }
  return d as Steuerdatei;
}

function typFuer(pfad: string): string {
  const endung = pfad.slice(pfad.lastIndexOf('.') + 1).toLowerCase();
  if (endung === 'webm') return 'audio/webm';
  if (endung === 'ogg' || endung === 'oga') return 'audio/ogg';
  if (endung === 'mp3') return 'audio/mpeg';
  if (endung === 'm4a' || endung === 'mp4') return 'audio/mp4';
  if (endung === 'wav') return 'audio/wav';
  if (endung === 'png') return 'image/png';
  if (endung === 'jpg' || endung === 'jpeg') return 'image/jpeg';
  if (endung === 'webp') return 'image/webp';
  if (endung === 'gif') return 'image/gif';
  return 'application/octet-stream';
}

/*
 * Liest ein Zip und hängt seine Szenen an die vorhandenen an. Liefert die
 * neue Gesamtliste; die Mediendateien liegen danach unter ihren neuen Pfaden
 * im Speicher.
 */
export async function lesePaket(
  roh: ArrayBuffer | Uint8Array,
  speicher: Speicher,
  vorhandene: Szene[]
): Promise<Szene[]> {
  const dateien = await entpackeZip(roh);
  const steuerText = dateien.get(STEUERDATEI);
  if (!steuerText) throw new VertonungsFehler(`Im Zip fehlt die Steuerdatei ${STEUERDATEI}.`);

  let geparst: unknown;
  try {
    geparst = JSON.parse(new TextDecoder().decode(steuerText));
  } catch {
    throw new VertonungsFehler('Die Steuerdatei ist kein gültiges JSON.');
  }
  const steuerung = pruefe(geparst);

  const gesamt = [...vorhandene];
  for (const alt of steuerung.szenen) {
    const neueId = naechsteKennung(gesamt);
    const umbenannt = new Map<string, string>();

    for (const pfad of dateienEiner(alt)) {
      /* Nur der Ordner wechselt, der Dateiname bleibt — so heißt der Ton
       * auch nach dem Import noch ton.webm. */
      const name = pfad.slice(pfad.lastIndexOf('/') + 1);
      umbenannt.set(pfad, `${szenenOrdner(neueId)}${name}`);
    }

    for (const [altPfad, neuPfad] of umbenannt) {
      const inhalt = dateien.get(altPfad);
      if (!inhalt) continue; // fehlende Datei: Szene läuft stumm weiter
      await speicher.legeDatei(neuPfad, { typ: typFuer(neuPfad), daten: inhalt.slice().buffer });
    }

    gesamt.push({
      ...alt,
      id: neueId,
      ...(alt.audio && umbenannt.has(alt.audio) ? { audio: umbenannt.get(alt.audio)! } : {}),
      medien: alt.medien.map((m) => ({ ...m, datei: umbenannt.get(m.datei) ?? m.datei })),
    });
  }

  return gesamt;
}

/* Bequemer Einstieg für Tests und Werkzeuge außerhalb der Oberfläche. */
export async function lesePaketInNeuenSpeicher(roh: ArrayBuffer | Uint8Array): Promise<{ szenen: Szene[]; speicher: Speicher }> {
  const speicher = await erzeugeSpeicher();
  return { szenen: await lesePaket(roh, speicher, []), speicher };
}
