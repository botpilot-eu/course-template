/*
 * Baut aus den Dateien eines Content-Baums die validierte Inhalts-Registry.
 *
 * Die Dateien kommen von der App über setzeInhalt() — sie weiß, wo ihr
 * content/ liegt, und sammelt es zur Buildzeit ein (modern/src/inhalt.ts,
 * Alias @inhalt in deren vite.config.ts).
 *
 * Einzel-Build: ein Sprachbaum. SPRACHE=alle: alle Bäume; `inhalt` ist ein
 * Live-Binding und wechselt mit wechsleSprache (siehe sprache.ts).
 *
 * baueInhalt() ist pur und nimmt die Datei-Maps als Argumente —
 * die Tests füttern es mit Fixtures statt mit dem echten Baum.
 */
import { SPRACHE, beiSprachwechsel, istSprache, type Sprache } from '../sprache';
import { parseGlossar } from './glossar';
import {
  InhaltsFehler,
  pruefeSortierbrett,
  pruefeTab,
  pruefeUebung,
  type Block,
  type Kapitel,
  type Tab,
  type Uebung,
} from './schema';

export type YamlMap = Record<string, unknown>; // relativer Pfad -> geparstes YAML
export type MdMap = Record<string, string>; // relativer Pfad -> Markdown-Quelltext

export interface KettenEintrag {
  nr: string;
  titel: string;
  text: string;
  teil: string;
  uebung?: string; // interne Route auf eine portierte Übung …
  link?: string; // … oder externer Link auf eine noch nicht portierte
}

export interface Uebersicht {
  zurueck?: { text: string; link: string };
  marke: string;
  titel: string;
  leads: string[];
  kette: KettenEintrag[];
}

export type Texte = Record<string, string | Record<string, string>>;

export interface Inhalt {
  texte: Texte;
  uebersicht: Uebersicht;
  uebungen: Record<string, Uebung>; // Schlüssel: Übungs-Id (z. B. "A")
  uebungsDirs: Record<string, string>; // Übungs-Id -> Verzeichnisname (für die custom-Auflösung)
  glossar: Record<string, string>; // normalisierter Begriff → Markdown-Erklärung
  chatsystem: Record<string, string>; // Übungs-Id -> chatsystem.md-Inhalt (optional pro Übung, siehe chat/kontext.ts)
  platformhelp: string; // Markdown des Hilfe-Overlays (rahmen/Hilfe.tsx)
}

/* Plattform-UI-Text nachschlagen, z. B. holeText(texte, 'merk-kicker.kern'). */
export function holeText(texte: Texte, schluessel: string): string {
  const [kopf, rest] = schluessel.split('.', 2) as [string, string | undefined];
  const wert = rest === undefined ? texte[kopf] : (texte[kopf] as Record<string, string> | undefined)?.[rest];
  if (typeof wert !== 'string')
    throw new InhaltsFehler('texte.yaml', `UI-Text "${schluessel}" fehlt`);
  return wert;
}

/* '{n}'-Platzhalter in UI-Texten ersetzen. */
export function fuelle(vorlage: string, werte: Record<string, string | number>): string {
  return vorlage.replace(/\{(\w+)\}/g, (_, name: string) => {
    if (!(name in werte)) throw new InhaltsFehler('texte.yaml', `Platzhalter "{${name}}" ohne Wert`);
    return String(werte[name]);
  });
}

/* Pfad relativ zu einem Verzeichnis auflösen; '..' erlaubt, aber nie über die Wurzel hinaus. */
function loesePfad(basis: string, pfad: string, kontext: string): string {
  const teile = basis === '' ? [] : basis.split('/');
  for (const teil of pfad.split('/')) {
    if (teil === '' || teil === '.') continue;
    if (teil === '..') {
      if (teile.length === 0)
        throw new InhaltsFehler(kontext, `datei:-Referenz "${pfad}" führt aus dem Content-Baum hinaus`);
      teile.pop();
    } else {
      teile.push(teil);
    }
  }
  return teile.join('/');
}

function holeDatei(yaml: YamlMap, md: MdMap, pfad: string, kontext: string): unknown {
  if (pfad.endsWith('.md')) {
    if (!(pfad in md)) throw new InhaltsFehler(kontext, `Markdown-Datei "${pfad}" existiert nicht`);
    return md[pfad];
  }
  if (pfad.endsWith('.yaml') || pfad.endsWith('.yml') || pfad.endsWith('.json')) {
    if (!(pfad in yaml)) throw new InhaltsFehler(kontext, `Datei "${pfad}" existiert nicht`);
    return yaml[pfad];
  }
  throw new InhaltsFehler(kontext, `datei:-Referenz "${pfad}" — nur .md, .yaml und .json werden aufgelöst`);
}

/* Ersetzt in params rekursiv jedes { datei: pfad } durch den Dateiinhalt.
 * { datei: pfad, wert: schluessel } greift einen Top-Level-Schlüssel heraus. */
function loeseParams(wert: unknown, tabDir: string, yaml: YamlMap, md: MdMap, kontext: string): unknown {
  if (Array.isArray(wert)) return wert.map((w) => loeseParams(w, tabDir, yaml, md, kontext));
  if (typeof wert === 'object' && wert !== null) {
    const o = wert as Record<string, unknown>;
    const schluessel = Object.keys(o);
    if (
      typeof o.datei === 'string' &&
      schluessel.every((k) => k === 'datei' || k === 'wert') &&
      (o.wert === undefined || typeof o.wert === 'string')
    ) {
      const pfad = loesePfad(tabDir, o.datei, kontext);
      const inhalt = holeDatei(yaml, md, pfad, kontext);
      if (o.wert === undefined) return inhalt;
      /* wert: darf einen verschachtelten Pfad nennen, z. B. thema.verlauf */
      let teil: unknown = inhalt;
      for (const stufe of (o.wert as string).split('.')) {
        teil = (teil as Record<string, unknown> | undefined)?.[stufe];
        if (teil === undefined)
          throw new InhaltsFehler(kontext, `"${pfad}" hat keinen Schlüssel "${o.wert}"`);
      }
      return teil;
    }
    return Object.fromEntries(
      Object.entries(o).map(([k, v]) => [k, loeseParams(v, tabDir, yaml, md, kontext)])
    );
  }
  return wert;
}

/* Ein md:-Baustein darf inline Markdown enthalten oder eine .md-Datei nennen. */
function loeseMd(wert: string, tabDir: string, yaml: YamlMap, md: MdMap, kontext: string): string {
  if (/^[\w./-]+\.md$/.test(wert.trim())) {
    const pfad = loesePfad(tabDir, wert.trim(), kontext);
    return holeDatei(yaml, md, pfad, kontext) as string;
  }
  return wert;
}

function loeseBloecke(bloecke: Block[], tabDir: string, yaml: YamlMap, md: MdMap, kontext: string): Block[] {
  return bloecke.map((b) => {
    if ('md' in b) return { ...b, md: loeseMd(b.md, tabDir, yaml, md, kontext) };
    if ('custom' in b)
      return { ...b, params: loeseParams(b.params, tabDir, yaml, md, kontext) as Record<string, unknown> };
    return b;
  });
}

export function baueInhalt(yaml: YamlMap, md: MdMap): Inhalt {
  /* Plattform-Texte */
  const texte = (yaml['texte.yaml'] ?? {}) as Texte;
  if (typeof texte !== 'object' || Array.isArray(texte))
    throw new InhaltsFehler('texte.yaml', 'muss ein YAML-Objekt sein');

  /* Übersicht (Landing-Route) */
  const ur = yaml['uebersicht.yaml'];
  if (ur === undefined) throw new InhaltsFehler('uebersicht.yaml', 'fehlt im Content-Baum');
  const uo = ur as Record<string, unknown>;
  const uebersicht: Uebersicht = {
    zurueck: uo.zurueck as Uebersicht['zurueck'],
    marke: String(uo.marke ?? ''),
    titel: String(uo.titel ?? ''),
    leads: Array.isArray(uo.leads) ? uo.leads.map(String) : [],
    kette: (Array.isArray(uo.kette) ? uo.kette : []).map((k, i) => {
      const ko = k as Record<string, unknown>;
      const eintrag: KettenEintrag = {
        nr: String(ko.nr ?? ''),
        titel: String(ko.titel ?? ''),
        text: String(ko.text ?? ''),
        teil: String(ko.teil ?? ''),
        uebung: ko.uebung === undefined ? undefined : String(ko.uebung),
        link: ko.link === undefined ? undefined : String(ko.link),
      };
      if ((eintrag.uebung === undefined) === (eintrag.link === undefined))
        throw new InhaltsFehler('uebersicht.yaml', `Ketten-Eintrag ${i + 1} braucht entweder "uebung:" oder "link:"`);
      return eintrag;
    }),
  };

  /* Übungen */
  const uebungen: Record<string, Uebung> = {};
  const uebungsDirs: Record<string, string> = {};
  const chatsystem: Record<string, string> = {};
  const uebungsPfade = Object.keys(yaml).filter((p) => /^[^/]+\/uebung\.yaml$/.test(p));

  for (const pfad of uebungsPfade) {
    const dir = pfad.split('/')[0];
    const kopf = pruefeUebung(pfad, yaml[pfad]);

    const buch =
      kopf.buchDatei === undefined
        ? undefined
        : (holeDatei(yaml, md, loesePfad(dir, kopf.buchDatei, pfad), pfad) as string);

    const sortierbrett =
      kopf.sortierbrettDatei === undefined
        ? undefined
        : pruefeSortierbrett(
            kopf.sortierbrettDatei,
            holeDatei(yaml, md, loesePfad(dir, kopf.sortierbrettDatei, pfad), pfad)
          );

    const kapitel: Kapitel[] = kopf.kapitel.map((k) => ({
      nr: k.nr,
      titel: k.titel,
      text: holeDatei(yaml, md, loesePfad(dir, k.textDatei, pfad), pfad) as string,
    }));

    const tabs: Record<string, Tab> = {};
    for (const st of kopf.stationen) {
      if (st.dir === undefined) continue;
      const tabPfad = `${dir}/${st.dir}/tab.yaml`;
      if (!(tabPfad in yaml))
        throw new InhaltsFehler(pfad, `Station ${st.nr} nennt "dir: ${st.dir}", aber ${tabPfad} existiert nicht`);
      const tabDir = `${dir}/${st.dir}`;
      const tab = pruefeTab(tabPfad, yaml[tabPfad]);
      if (tab.band.einleitung !== undefined)
        tab.band.einleitung = holeDatei(yaml, md, loesePfad(tabDir, tab.band.einleitung, tabPfad), tabPfad) as string;
      tab.werk.links = loeseBloecke(tab.werk.links, tabDir, yaml, md, tabPfad);
      tab.werk.rechts = loeseBloecke(tab.werk.rechts, tabDir, yaml, md, tabPfad);
      tab.werk.voll = loeseBloecke(tab.werk.voll, tabDir, yaml, md, tabPfad);
      tabs[st.dir] = tab;
    }

    /* Waisen-Check: jedes Tab-Verzeichnis muss in stationen: genannt sein. */
    const genannt = new Set(kopf.stationen.map((s) => s.dir).filter(Boolean));
    for (const p of Object.keys(yaml)) {
      const m = p.match(new RegExp(`^${dir}/([^/]+)/tab\\.yaml$`));
      if (m && !genannt.has(m[1]))
        throw new InhaltsFehler(pfad, `Tab-Verzeichnis "${m[1]}" existiert, steht aber nicht in "stationen:"`);
    }

    const { buchDatei: _weg, sortierbrettDatei: _weg2, kapitel: _weg3, ...rest } = kopf;
    if (rest.id in uebungen)
      throw new InhaltsFehler(pfad, `Übungs-Id "${rest.id}" ist doppelt vergeben`);
    uebungen[rest.id] = { ...rest, buch, sortierbrett, kapitel, tabs };
    uebungsDirs[rest.id] = dir;

    /* chatsystem.md: optionaler Systemprompt-Baustein für den Chat (siehe
     * chat/kontext.ts) — wie glossar.md nicht Teil der validierten DSL,
     * einfach roher Markdown-Text, wenn die Datei existiert. */
    const chatsystemRoh = md[`${dir}/chatsystem.md`];
    if (typeof chatsystemRoh === 'string') chatsystem[rest.id] = chatsystemRoh;
  }

  const glossarRoh = md['glossar.md'];
  const glossar = typeof glossarRoh === 'string' ? parseGlossar(glossarRoh) : {};

  const platformhelpRoh = md['platformhelp.md'];
  const platformhelp = typeof platformhelpRoh === 'string' ? platformhelpRoh : '';

  return { texte, uebersicht, uebungen, uebungsDirs, glossar, chatsystem, platformhelp };
}

/* ---- Der Content-Baum der App ---- */

/*
 * Glob-Schlüssel sind Dateipfade (…/content/<sprache>/rest). Einzel- und
 * Gesamt-Build teilen sich diese Gruppierung — der Einzel-Build hat nur
 * einen Schlüssel in der Map.
 */
export function gruppiereNachSprache<T>(dateien: Record<string, T>): Partial<Record<Sprache, Record<string, T>>> {
  const baeume: Partial<Record<Sprache, Record<string, T>>> = {};
  for (const [pfad, wert] of Object.entries(dateien)) {
    const norm = pfad.split('?')[0].replace(/\\/g, '/');
    const m = norm.match(/\/content\/([^/]+)\/(.*)$/);
    if (!m) continue;
    const kopf = m[1];
    const rest = m[2];
    if (!istSprache(kopf) || rest === undefined) continue;
    (baeume[kopf] ??= {})[rest] = wert;
  }
  return baeume;
}

function nimmInhalt(s: Sprache): Inhalt {
  const treffer = inhalte[s] ?? Object.values(inhalte)[0];
  if (!treffer) throw new Error('kein Content-Baum geladen — setzeInhalt() aufgerufen? SPRACHE und content/ prüfen');
  return treffer;
}

export const inhalte: Partial<Record<Sprache, Inhalt>> = {};

/*
 * `inhalt` ist ein Live-Binding: wechsleSprache weist neu zu, alle Importe
 * sehen den neuen Wert (siehe sprache.ts und das Remount in start.tsx).
 * Vor setzeInhalt() ist es undefined — deshalb ruft die App es in ihrem
 * Einstieg auf, bevor gerendert wird.
 */
export let inhalt: Inhalt;

/*
 * Den Content-Baum übergeben. Die Dateien sammelt die App ein, nicht die
 * Plattform: bis zur Extraktion standen hier zwei
 * import.meta.glob('@inhalt/**')-Aufrufe, die in das content-Verzeichnis der
 * App hineingriffen — ein Alias, den nur diese eine App definiert. Jetzt
 * reicht die App die fertigen Datei-Maps herein (siehe modern/src/inhalt.ts).
 *
 * Die Schlüssel sind Dateipfade; alles unter content/<sprache>/ wird nach
 * Sprache gruppiert und je Sprache zu einer geprüften Registry gebaut.
 */
export function setzeInhalt(yaml: YamlMap, md: MdMap): void {
  const yamlBaeume = gruppiereNachSprache(yaml);
  const mdBaeume = gruppiereNachSprache(md);
  for (const s of new Set([...Object.keys(yamlBaeume), ...Object.keys(mdBaeume)])) {
    if (!istSprache(s)) continue;
    inhalte[s] = baueInhalt(yamlBaeume[s] ?? {}, mdBaeume[s] ?? {});
  }
  inhalt = nimmInhalt(SPRACHE);
}

beiSprachwechsel((s) => {
  inhalt = nimmInhalt(s);
});
