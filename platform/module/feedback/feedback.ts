/*
 * Feedback-Modus: Schalter in den Einstellungen, frei schwebendes Fenster
 * (FeedbackFenster.tsx). An/Aus überlebt Reload (localStorage), analog zur
 * Aufzeichnung in der App. Hörer (App) blenden das Fenster ein und aus.
 *
 * Die Einträge liegen als spur-Ereignisse ('feedback') in dessen IndexedDB —
 * feedback hat keinen eigenen dauerhaften Speicher. Das ist die einzige
 * Kante zwischen zwei Modulen und bewusst so. Ohne gesetzte spur-Instanz
 * bleibt die Liste leer, statt die Übung anzuhalten.
 */
import { beschreibeZiel, kappeMitAuslassung, kompakterPfad, sinnvollesZiel, spurMarke } from '@platform/kern/ziel';
import { speicher } from '@platform/konfig';

export const FEEDBACK_SPEICHER = () => speicher('feedback-an');
export const FEEDBACK_TEXT_MAX = 500;

const hoerer = new Set<(an: boolean) => void>();

export function ladeFeedbackAn(): boolean {
  try {
    return localStorage.getItem(FEEDBACK_SPEICHER()) === 'ja';
  } catch {
    return false;
  }
}

export function setzFeedbackAn(an: boolean): void {
  try {
    localStorage.setItem(FEEDBACK_SPEICHER(), an ? 'ja' : 'nein');
  } catch {
    /* privates Surfen o. Ä. */
  }
  for (const fn of hoerer) fn(an);
}

export function beiFeedbackWechsel(fn: (an: boolean) => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

/* ---- Aktiver Feedback-Speicher für Pin-Markierungen ---- */

export interface FeedbackEintrag {
  id: string;
  text: string;
  target?: string;
  mark?: string;
  hash?: string;
  crumb?: string;
  label?: string;
  akzeptiert?: boolean;
  timestamp: number;
}

const meingefuegtesFeedback = new Map<string, FeedbackEintrag>();
const listeHoerer = new Set<() => void>();

function erstelleSchluessel(data: { mark?: string; target?: string; hash?: string }): string {
  if (data.mark) return `mark:${data.mark}`;
  if (data.target) return `target:${data.target}`;
  return `id:${Math.random().toString(36).slice(2, 9)}`;
}

export function speichereFeedbackEintrag(data: {
  text: string;
  hash?: string;
  crumb?: string;
  target?: string;
  mark?: string;
  label?: string;
  akzeptiert?: boolean | string;
}): FeedbackEintrag {
  const key = erstelleSchluessel(data);
  const istAkzeptiert =
    typeof data.akzeptiert === 'boolean'
      ? data.akzeptiert
      : data.akzeptiert === 'ja' || data.akzeptiert === 'true';

  const eintrag: FeedbackEintrag = {
    id: key,
    text: data.text,
    target: data.target,
    mark: data.mark,
    hash: data.hash,
    crumb: data.crumb,
    label: data.label,
    akzeptiert: istAkzeptiert,
    timestamp: Date.now(),
  };
  meingefuegtesFeedback.set(key, eintrag);
  for (const fn of listeHoerer) fn();
  return eintrag;
}

export function loescheFeedbackEintrag(keyOrElement: string | Element): boolean {
  let key: string | undefined;
  if (typeof keyOrElement === 'string') {
    key = keyOrElement;
  } else {
    const eintrag = findeFeedbackFuerZiel(keyOrElement);
    if (eintrag) key = eintrag.id;
  }
  if (key && meingefuegtesFeedback.has(key)) {
    meingefuegtesFeedback.delete(key);
    for (const fn of listeHoerer) fn();
    return true;
  }
  return false;
}

export function toggleAkzeptiert(keyOrElement: string | Element): boolean {
  let key: string | undefined;
  if (typeof keyOrElement === 'string') {
    key = keyOrElement;
  } else {
    const eintrag = findeFeedbackFuerZiel(keyOrElement);
    if (eintrag) key = eintrag.id;
  }
  if (key && meingefuegtesFeedback.has(key)) {
    const alt = meingefuegtesFeedback.get(key)!;
    const neuState = !alt.akzeptiert;
    alt.akzeptiert = neuState;
    for (const fn of listeHoerer) fn();
    return neuState;
  }
  return false;
}

export function holeAktiveFeedbacks(): FeedbackEintrag[] {
  return Array.from(meingefuegtesFeedback.values());
}

export function beiFeedbackListeWechsel(fn: () => void): () => void {
  listeHoerer.add(fn);
  return () => {
    listeHoerer.delete(fn);
  };
}

export function findeFeedbackFuerZiel(el: Element): FeedbackEintrag | undefined {
  const me = sinnvollesZiel(el);
  const mark = spurMarke(me);
  const target = kompakterPfad(me);

  for (const eintrag of meingefuegtesFeedback.values()) {
    if (mark && eintrag.mark === mark) return eintrag;
    if (target && eintrag.target === target) return eintrag;
  }
  return undefined;
}

export function leereAlleFeedbacks(): void {
  meingefuegtesFeedback.clear();
  for (const fn of listeHoerer) fn();
}

export async function ladeFeedbacksFuerSitzung(sessionId?: string): Promise<void> {
  leereAlleFeedbacks();
  try {
    const filter = sessionId ? { session: sessionId, events: ['feedback'] } : { events: ['feedback'] };
    const events = (await holeSpur()?.read(filter)) ?? [];
    for (const e of events) {
      if (e.data && e.data.text && e.data.text.trim() !== '' && e.data.status !== 'cleared') {
        speichereFeedbackEintrag(e.data as any);
      }
    }
  } catch {
    /* fallback */
  }
}

/* ---- Pin-Aktionen zum Öffnen des Editors ---- */

const pinEditorHoerer = new Set<(ziel: Element, eintrag?: FeedbackEintrag) => void>();

export function oeffneFeedbackEditor(ziel: Element, eintrag?: FeedbackEintrag): void {
  for (const fn of pinEditorHoerer) fn(ziel, eintrag);
}

export function beiPinEditorOeffnen(fn: (ziel: Element, eintrag?: FeedbackEintrag) => void): () => void {
  pinEditorHoerer.add(fn);
  return () => {
    pinEditorHoerer.delete(fn);
  };
}

function maskiereWert(val: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(val);
  }
  return val.replace(/["\\]/g, '\\$&');
}

export function findeElementFuerFeedback(eintrag: FeedbackEintrag): Element | null {
  if (eintrag.mark) {
    try {
      const el = document.querySelector(`[data-spur="${maskiereWert(eintrag.mark)}"]`);
      if (el) return el;
    } catch {
      /* fallback */
    }
  }
  if (eintrag.target) {
    try {
      const el = document.querySelector(eintrag.target);
      if (el) return el;
    } catch {
      /* fallback */
    }
  }
  return null;
}

/* ---- YAML-Export von allen Feedback-Einträgen ---- */

import { dump } from 'js-yaml';
import { holeSpur } from '@modul/spur/instanz';

export async function liefereAlleFeedbacksFuerExport(): Promise<Record<string, unknown>[]> {
  const aktive = holeAktiveFeedbacks();
  if (aktive.length > 0) {
    return aktive.map((f) => ({
      text: f.text,
      label: f.label ?? '',
      target: f.target ?? '',
      ...(f.mark ? { mark: f.mark } : {}),
      crumb: f.crumb ?? '',
      hash: f.hash ?? '',
      akzeptiert: Boolean(f.akzeptiert),
      timestamp: f.timestamp,
    }));
  }

  try {
    const events = (await holeSpur()?.read({ events: ['feedback'] })) ?? [];
    return events
      .filter((e) => e.data && e.data.text && e.data.text.trim() !== '' && e.data.status !== 'cleared')
      .map((e) => ({
        text: e.data.text,
        label: e.data.label ?? '',
        target: e.data.target ?? '',
        ...(e.data.mark ? { mark: e.data.mark } : {}),
        crumb: e.data.crumb ?? '',
        hash: e.data.hash ?? '',
        time: e.time,
      }));
  } catch {
    return [];
  }
}

export async function exportiereFeedbackAlsYaml(dateiname = 'feedback.yaml'): Promise<string> {
  const liste = await liefereAlleFeedbacksFuerExport();
  const yamlStr = dump(liste, { noRefs: true, indent: 2 });
  if (
    typeof document !== 'undefined' &&
    document.createElement &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const blob = new Blob([yamlStr], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = dateiname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }
  return yamlStr;
}




