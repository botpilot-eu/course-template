/*
 * Das Schema der Content-DSL: Typen + Validierung.
 * Validierung ist handgeschrieben und wirft deutsche, sprechende Fehler —
 * sie läuft beim Laden (Dev-Modus) und in den Tests über den echten Content-Baum.
 */

export type MerkArt = 'kern' | 'grund' | 'umgang' | 'besser' | 'gestalt';
export const MERK_ARTEN: MerkArt[] = ['kern', 'grund', 'umgang', 'besser', 'gestalt'];

/* Ein Baustein im Arbeitsbereich. Genau einer der sieben Typen, optional gegated. */
export interface MdBlock { md: string; wenn?: 'erledigt' }
/* titel überschreibt den Standard-Kicker der Art (texte.yaml, merk-kicker). */
export interface MerkBlock { merk: { art: MerkArt; text: string; titel?: string }; wenn?: 'erledigt' }
/* Einladung zu einem optionalen Umweg: Kasten mit Titel, Text und Sprung-Knopf. */
export interface AbzweigBlock {
  abzweig: { titel: string; text: string; knopf: string; ziel: string };
  wenn?: 'erledigt';
}
/* weiter: "Text" führt zur nächsten Station; die Objektform erlaubt ein
 * anderes Ziel (sortierbrett, buch, station-<nr>). */
export interface WeiterBlock { weiter: { text: string; ziel?: string }; wenn?: 'erledigt' }
export interface CustomBlock { custom: string; params: Record<string, unknown>; wenn?: 'erledigt' }
/* Ein Bild. alt: ist Pflicht (accessible name, siehe modern/test/beschriftung.test.tsx),
 * bu: ist eine optionale Bildunterschrift. */
export interface BildBlock { bild: { quelle: string; alt: string; bu?: string }; wenn?: 'erledigt' }
/* Eine Audiodatei mit Titelzeile. titel: ist Pflicht — dient zugleich als
 * accessible name und als Label, das Spur aufzeichnet. dauer: ist eine
 * optionale Anzeige, bevor die Datei geladen wurde (preload="none"). */
export interface TonBlock { ton: { quelle: string; titel: string; dauer?: string }; wenn?: 'erledigt' }
export type Block = MdBlock | MerkBlock | WeiterBlock | AbzweigBlock | CustomBlock | BildBlock | TonBlock;

export interface Auftrag {
  text: string;
  /* Auto-Häkchen: ein Custom-Block meldet dieses Signal … */
  signal?: string;
  /* … oder Selbst-Häkchen: die Lernenden haken selbst ab. */
  selbst?: boolean;
}

export interface Tab {
  name: string;
  opt: boolean; // optionale Station: im Schnellweg blass
  band: { ueberschrift: string; einleitung?: string };
  /* Ohne Aufträge gilt die Station sofort als erledigt (z. B. Freies Labor). */
  auftraege: Auftrag[];
  /* Entweder zweispaltig (links/rechts) oder einspaltig (voll). */
  werk: { links: Block[]; rechts: Block[]; voll: Block[] };
}

export interface StationEintrag {
  nr: number;
  dir?: string;     // Tab-Verzeichnis — die Station ist portiert
  geplant?: string; // nur der Name — die Station existiert noch nicht
  kapitel?: string; // Kapitel-Nr. (z. B. "I") — ohne Angabe gehört die Station zu keinem Kapitel
}

/* Ein Kapitel gruppiert Stationen zu einer eigenen Reiter-Reihe. Die meisten
 * Übungen haben keins. "text" ist im Rohformat der Dateiname, in Uebung.kapitel
 * (nach lade.ts) bereits aufgelöster Markdown-Inhalt. */
export interface KapitelKopf { nr: string; titel: string; textDatei: string }
export interface Kapitel { nr: string; titel: string; text: string }

export interface DirekteinstiegZiel { knopf: string; emoji?: string; ziel: string }

/* Sortierbrett: Karten Aussagen in Fächer sortieren (karten.yaml je Übung). */
export interface SortierFach { id: string; titel: string; text: string }
export interface SortierKarte { t: string; a: string; e: string; bsp?: { vage: string; genau: string } }
/* runde: wie viele Karten auf einmal ausgeteilt werden. Ohne Angabe alle auf
 * einmal (das Verhalten der Übungen B–F). Fünfzehn Karten mit je drei Knöpfen
 * sind sonst fünfundvierzig Entscheidungen in derselben Optik. */
export interface Sortierbrett { intro: string; faecher: SortierFach[]; karten: SortierKarte[]; runde?: number }

export function pruefeSortierbrett(pfad: string, roh: unknown): Sortierbrett {
  const o = objekt(pfad, roh, 'karten.yaml');
  if (!Array.isArray(o.faecher) || o.faecher.length === 0)
    throw new InhaltsFehler(pfad, '"faecher:" braucht mindestens einen Eintrag');
  const faecher: SortierFach[] = o.faecher.map((f, i) => {
    const fo = objekt(`${pfad} (Fach ${i + 1})`, f, 'Ein Fach');
    return {
      id: text(`${pfad} (Fach ${i + 1})`, fo, 'id'),
      titel: text(`${pfad} (Fach ${i + 1})`, fo, 'titel'),
      text: text(`${pfad} (Fach ${i + 1})`, fo, 'text'),
    };
  });
  const fachIds = new Set(faecher.map((f) => f.id));
  if (!Array.isArray(o.karten) || o.karten.length === 0)
    throw new InhaltsFehler(pfad, '"karten:" braucht mindestens einen Eintrag');
  const karten: SortierKarte[] = o.karten.map((k, i) => {
    const ko = objekt(`${pfad} (Karte ${i + 1})`, k, 'Eine Karte');
    const a = text(`${pfad} (Karte ${i + 1})`, ko, 'a');
    if (!fachIds.has(a))
      throw new InhaltsFehler(`${pfad} (Karte ${i + 1})`, `Fach "${a}" ist in "faecher:" nicht deklariert`);
    const bsp =
      ko.bsp === undefined
        ? undefined
        : (() => {
            const b = objekt(`${pfad} (Karte ${i + 1})`, ko.bsp, '"bsp:"');
            return { vage: text(pfad, b, 'vage'), genau: text(pfad, b, 'genau') };
          })();
    return { t: text(`${pfad} (Karte ${i + 1})`, ko, 't'), a, e: text(`${pfad} (Karte ${i + 1})`, ko, 'e'), bsp };
  });
  let runde: number | undefined;
  if (o.runde !== undefined) {
    if (typeof o.runde !== 'number' || !Number.isInteger(o.runde) || o.runde < 1)
      throw new InhaltsFehler(pfad, `"runde:" muss eine ganze Zahl ab 1 sein, nicht ${JSON.stringify(o.runde)}`);
    runde = o.runde;
  }
  return { intro: text(pfad, o, 'intro'), faecher, karten, runde };
}

export interface Uebung {
  id: string;
  slug: string;
  typzeile: string;
  titel: string;
  untertitel: string;
  leitfarbe: string;
  buch?: string; // Markdown-Inhalt (bereits aufgelöst)
  sortierbrett?: Sortierbrett;
  fusszeile?: string;
  direkteinstieg: DirekteinstiegZiel[];
  kapitel: Kapitel[]; // leer = Übung ohne Kapitel
  stationen: StationEintrag[];
  tabs: Record<string, Tab>; // key = Tab-Verzeichnisname
}

export class InhaltsFehler extends Error {
  constructor(pfad: string, meldung: string) {
    super(`${pfad}: ${meldung}`);
    this.name = 'InhaltsFehler';
  }
}

function objekt(pfad: string, wert: unknown, was: string): Record<string, unknown> {
  if (typeof wert !== 'object' || wert === null || Array.isArray(wert))
    throw new InhaltsFehler(pfad, `${was} muss ein YAML-Objekt sein`);
  return wert as Record<string, unknown>;
}

function text(pfad: string, o: Record<string, unknown>, feld: string): string {
  const w = o[feld];
  if (typeof w !== 'string' || w.trim() === '')
    throw new InhaltsFehler(pfad, `Pflichtfeld "${feld}" fehlt oder ist kein Text`);
  return w;
}

/* Die DSL sagt ja/nein statt true/false — beides wird akzeptiert. */
function jaNein(pfad: string, wert: unknown, feld: string): boolean {
  if (wert === undefined) return false;
  if (wert === 'ja' || wert === true) return true;
  if (wert === 'nein' || wert === false) return false;
  throw new InhaltsFehler(pfad, `Feld "${feld}" muss "ja" oder "nein" sein, nicht ${JSON.stringify(wert)}`);
}

function pruefeWenn(pfad: string, o: Record<string, unknown>): 'erledigt' | undefined {
  if (o.wenn === undefined) return undefined;
  if (o.wenn === 'erledigt') return 'erledigt';
  throw new InhaltsFehler(pfad, `"wenn:" kennt nur den Wert "erledigt", nicht ${JSON.stringify(o.wenn)}`);
}

export function pruefeBlock(pfad: string, roh: unknown): Block {
  const o = objekt(pfad, roh, 'Ein Baustein');
  const typen = ['md', 'merk', 'weiter', 'abzweig', 'custom', 'bild', 'ton'].filter((t) => t in o);
  if (typen.length !== 1)
    throw new InhaltsFehler(
      pfad,
      `Ein Baustein braucht genau einen der Typen md/merk/weiter/abzweig/custom/bild/ton, gefunden: [${typen.join(', ') || 'keiner'}]`
    );
  const wenn = pruefeWenn(pfad, o);
  switch (typen[0]) {
    case 'md': {
      if (typeof o.md !== 'string') throw new InhaltsFehler(pfad, '"md:" muss Text (Inline-Markdown) oder eine datei:-Referenz sein');
      return { md: o.md, wenn };
    }
    case 'merk': {
      const m = objekt(pfad, o.merk, '"merk:"');
      const art = text(pfad, m, 'art');
      if (!MERK_ARTEN.includes(art as MerkArt))
        throw new InhaltsFehler(pfad, `Merk-Art "${art}" ist unbekannt. Bekannt: ${MERK_ARTEN.join(', ')}`);
      return {
        merk: {
          art: art as MerkArt,
          text: text(pfad, m, 'text'),
          titel: m.titel === undefined ? undefined : String(m.titel),
        },
        wenn,
      };
    }
    case 'weiter': {
      if (typeof o.weiter === 'string') return { weiter: { text: o.weiter }, wenn };
      const w = objekt(pfad, o.weiter, '"weiter:"');
      return {
        weiter: { text: text(pfad, w, 'text'), ziel: w.ziel === undefined ? undefined : String(w.ziel) },
        wenn,
      };
    }
    case 'abzweig': {
      const a = objekt(pfad, o.abzweig, '"abzweig:"');
      return {
        abzweig: {
          titel: text(pfad, a, 'titel'),
          text: text(pfad, a, 'text'),
          knopf: text(pfad, a, 'knopf'),
          ziel: text(pfad, a, 'ziel'),
        },
        wenn,
      };
    }
    case 'custom': {
      if (typeof o.custom !== 'string') throw new InhaltsFehler(pfad, '"custom:" braucht einen Komponentennamen (z. B. zwei-regler/satzseite)');
      const params = o.params === undefined ? {} : objekt(pfad, o.params, '"params:"');
      return { custom: o.custom, params, wenn };
    }
    case 'bild': {
      const b = objekt(pfad, o.bild, '"bild:"');
      return {
        bild: {
          quelle: text(pfad, b, 'quelle'),
          alt: text(pfad, b, 'alt'),
          bu: b.bu === undefined ? undefined : String(b.bu),
        },
        wenn,
      };
    }
    case 'ton': {
      const n = objekt(pfad, o.ton, '"ton:"');
      return {
        ton: {
          quelle: text(pfad, n, 'quelle'),
          titel: text(pfad, n, 'titel'),
          dauer: n.dauer === undefined ? undefined : String(n.dauer),
        },
        wenn,
      };
    }
  }
  throw new InhaltsFehler(pfad, 'unerreichbar');
}

export function pruefeTab(pfad: string, roh: unknown): Tab {
  const o = objekt(pfad, roh, 'tab.yaml');
  const band = objekt(pfad, o.band, '"band:"');
  const einleitung = band.einleitung === undefined ? undefined : String(band.einleitung);

  const rohAuftraege = o.auftraege === undefined ? [] : o.auftraege;
  if (!Array.isArray(rohAuftraege))
    throw new InhaltsFehler(pfad, '"auftraege:" muss eine Liste sein');
  if (rohAuftraege.length > 3)
    throw new InhaltsFehler(pfad, `höchstens drei Aufträge je Station (siehe Konzept), gefunden: ${rohAuftraege.length}`);
  const auftraege: Auftrag[] = rohAuftraege.map((a, i) => {
    const ao = objekt(`${pfad} (Auftrag ${i + 1})`, a, 'Ein Auftrag');
    const signal = ao.signal === undefined ? undefined : String(ao.signal);
    const selbst = jaNein(`${pfad} (Auftrag ${i + 1})`, ao.selbst, 'selbst');
    if ((signal === undefined) === !selbst)
      throw new InhaltsFehler(
        `${pfad} (Auftrag ${i + 1})`,
        'Ein Auftrag braucht entweder "signal:" (Auto-Häkchen) oder "selbst: ja" (Selbst-Häkchen)'
      );
    return { text: text(`${pfad} (Auftrag ${i + 1})`, ao, 'text'), signal, selbst };
  });

  const werk = objekt(pfad, o.werk, '"werk:"');
  const spalte = (name: 'links' | 'rechts' | 'voll'): Block[] => {
    const roh = werk[name];
    if (roh === undefined) return [];
    if (!Array.isArray(roh)) throw new InhaltsFehler(pfad, `"werk.${name}:" muss eine Liste von Bausteinen sein`);
    return roh.map((b, i) => pruefeBlock(`${pfad} (werk.${name}[${i}])`, b));
  };
  const voll = spalte('voll');
  const links = spalte('links');
  const rechts = spalte('rechts');
  if (voll.length > 0 && (links.length > 0 || rechts.length > 0))
    throw new InhaltsFehler(pfad, '"werk:" ist entweder einspaltig (voll) oder zweispaltig (links/rechts), nicht beides');

  return {
    name: text(pfad, o, 'name'),
    opt: jaNein(pfad, o.opt, 'opt'),
    band: { ueberschrift: text(pfad, band, 'ueberschrift'), einleitung },
    auftraege,
    werk: { links, rechts, voll },
  };
}

/* "I", "II" … — muss URL-tauglich sein (landet in #/B/kapitel-I) und darf nicht
 * "ja"/"nein"/leer sein (YAML-1.2-Fallen wie "weg: ja", siehe plan-kritik-def.md). */
const KAPITEL_NR = /^[A-Za-z0-9-]+$/;

/* Kapitel-Kopf: nr, titel, text (Dateiname — aufgelöst erst in lade.ts). */
function pruefeKapitelKopf(pfad: string, roh: unknown, index: number): KapitelKopf {
  const ko = objekt(`${pfad} (Kapitel ${index + 1})`, roh, 'Ein Kapitel-Eintrag');
  const nr = text(`${pfad} (Kapitel ${index + 1})`, ko, 'nr');
  if (!KAPITEL_NR.test(nr))
    throw new InhaltsFehler(`${pfad} (Kapitel ${index + 1})`, `"nr:" muss aus Buchstaben/Ziffern/Bindestrich bestehen, nicht "${nr}"`);
  return {
    nr,
    titel: text(`${pfad} (Kapitel ${index + 1})`, ko, 'titel'),
    textDatei: text(`${pfad} (Kapitel ${index + 1})`, ko, 'text'),
  };
}

/* Prüft uebung.yaml — die Tabs kommen separat dazu (siehe lade.ts). */
export function pruefeUebung(
  pfad: string,
  roh: unknown
): Omit<Uebung, 'tabs' | 'buch' | 'sortierbrett' | 'kapitel'> & {
  buchDatei?: string;
  sortierbrettDatei?: string;
  kapitel: KapitelKopf[];
} {
  const o = objekt(pfad, roh, 'uebung.yaml');
  if (!Array.isArray(o.stationen) || o.stationen.length === 0)
    throw new InhaltsFehler(pfad, '"stationen:" braucht mindestens einen Eintrag');
  const stationen: StationEintrag[] = o.stationen.map((s, i) => {
    const so = objekt(`${pfad} (Station ${i + 1})`, s, 'Ein Stations-Eintrag');
    const nr = so.nr;
    if (typeof nr !== 'number') throw new InhaltsFehler(`${pfad} (Station ${i + 1})`, '"nr:" fehlt oder ist keine Zahl');
    const dir = so.dir === undefined ? undefined : String(so.dir);
    const geplant = so.geplant === undefined ? undefined : String(so.geplant);
    if ((dir === undefined) === (geplant === undefined))
      throw new InhaltsFehler(
        `${pfad} (Station ${i + 1})`,
        'Eine Station braucht entweder "dir:" (portiert) oder "geplant:" (nur der Name)'
      );
    const kapitel = so.kapitel === undefined ? undefined : String(so.kapitel);
    return { nr, dir, geplant, kapitel };
  });
  const nummern = stationen.map((s) => s.nr);
  if (new Set(nummern).size !== nummern.length)
    throw new InhaltsFehler(pfad, `Stationsnummern müssen eindeutig sein: [${nummern.join(', ')}]`);

  const kapitel: KapitelKopf[] = !Array.isArray(o.kapitel)
    ? []
    : o.kapitel.map((k, i) => pruefeKapitelKopf(pfad, k, i));
  const kapitelNummern = kapitel.map((k) => k.nr);
  if (new Set(kapitelNummern).size !== kapitelNummern.length)
    throw new InhaltsFehler(pfad, `Kapitelnummern müssen eindeutig sein: [${kapitelNummern.join(', ')}]`);

  /* Referenzen, Zusammenhalt und Reihenfolge — anhand der tatsächlichen
   * Anzeigereihenfolge (nach nr sortiert, wie UebungsSeite.tsx sie gruppiert). */
  const sortiert = [...stationen].sort((a, b) => a.nr - b.nr);
  const kapitelSet = new Set(kapitelNummern);
  const gesehen: string[] = [];
  let aktuell: string | undefined;
  let kapitellosGesehen = false;
  for (const st of sortiert) {
    if (st.kapitel === undefined) {
      kapitellosGesehen = true;
      aktuell = undefined;
      continue;
    }
    if (kapitellosGesehen)
      throw new InhaltsFehler(
        pfad,
        `Station ${st.nr} nennt "kapitel: ${st.kapitel}", aber davor steht schon eine Station ohne Kapitel — kapitellose Stationen dürfen nur am Ende stehen`
      );
    if (!kapitelSet.has(st.kapitel))
      throw new InhaltsFehler(pfad, `Station ${st.nr} nennt "kapitel: ${st.kapitel}", das ist in "kapitel:" nicht deklariert`);
    if (st.kapitel !== aktuell) {
      if (gesehen.includes(st.kapitel))
        throw new InhaltsFehler(
          pfad,
          `Kapitel "${st.kapitel}" ist unterbrochen: Station ${st.nr} gehört wieder dazu, dazwischen lag ein anderes Kapitel`
        );
      gesehen.push(st.kapitel);
      aktuell = st.kapitel;
    }
  }
  const verwaist = kapitelNummern.filter((nr) => !gesehen.includes(nr));
  if (verwaist.length > 0)
    throw new InhaltsFehler(pfad, `Kapitel ohne Station: [${verwaist.join(', ')}]`);
  if (gesehen.join(',') !== kapitelNummern.join(','))
    throw new InhaltsFehler(
      pfad,
      `"kapitel:" muss in der Reihenfolge der Stationen stehen: erwartet [${gesehen.join(', ')}], gefunden [${kapitelNummern.join(', ')}]`
    );

  const direkteinstieg: DirekteinstiegZiel[] = !Array.isArray(o.direkteinstieg)
    ? []
    : o.direkteinstieg.map((d, i) => {
        const dOb = objekt(`${pfad} (direkteinstieg ${i + 1})`, d, 'Ein Direkteinstieg-Ziel');
        return {
          knopf: text(`${pfad} (direkteinstieg ${i + 1})`, dOb, 'knopf'),
          emoji: dOb.emoji === undefined ? undefined : String(dOb.emoji),
          ziel: text(`${pfad} (direkteinstieg ${i + 1})`, dOb, 'ziel'),
        };
      });

  return {
    id: text(pfad, o, 'id'),
    slug: text(pfad, o, 'slug'),
    typzeile: text(pfad, o, 'typzeile'),
    titel: text(pfad, o, 'titel'),
    untertitel: text(pfad, o, 'untertitel'),
    leitfarbe: text(pfad, o, 'leitfarbe'),
    buchDatei: o.buch === undefined ? undefined : String(o.buch),
    sortierbrettDatei: o.sortierbrett === undefined ? undefined : String(o.sortierbrett),
    fusszeile: o.fusszeile === undefined ? undefined : String(o.fusszeile),
    direkteinstieg,
    kapitel,
    stationen,
  };
}
