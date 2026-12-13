/*
 * "Springen" in der Ansehen-Liste: von einem aufgezeichneten Ereignis zur
 * Stelle, an der es passiert ist.
 *
 * Ein SpurEvent speichert keinen Selektor (nur module/vertonung/ziel.ts tut
 * das, für seine eigene Wiedergabe) — was da ist, ist context.exercise und
 * context.station (bei modern/makro/flow) und data.label (die Beschriftung
 * des geklickten Elements, wenn collect.labels an ist, siehe
 * module/spur/README.md).
 * Das zusammen reicht für einen ehrlichen Best-Effort-Sprung:
 *
 *   1. Übung und Reiter (Tab) selektieren, falls context.exercise/context.
 *      station von der aktuellen Ansicht abweichen.
 *   2. Element mit genau dieser Beschriftung suchen — kurz warten, damit
 *      die neue Seite gerendert hat.
 *   3. Genau ein Treffer: kurz markieren. Kein oder mehrdeutiger Treffer:
 *      nichts weiter — der Listeneintrag bleibt ohne Wirkung, das ist die
 *      stille Haltung, die auch holeSpur() überall sonst hat.
 */
import { navigiereZuPfad } from '@platform/kern/navigiere';
import { kappeMitAuslassung } from '@platform/kern/ziel';
import { parseHash, pfadZuUebung } from '@platform/useHashRoute';
import type { SpurEvent } from './types';

const BEDIENBAR = 'button, a, [data-spur], input, select, label, [role="button"], summary';
const MARKIER_KLASSE = 'datenspende-treffer';
const MARKIER_DAUER_MS = 1600;

export function kannSpringen(e: SpurEvent): boolean {
  return Boolean(e.data?.label) || Boolean(e.context?.exercise);
}

function beschriftungVon(el: Element): string {
  const roh = el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '';
  return kappeMitAuslassung(roh, 500);
}

function markiere(el: Element): void {
  el.classList.add(MARKIER_KLASSE);
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => el.classList.remove(MARKIER_KLASSE), MARKIER_DAUER_MS);
}

function sucheUndMarkiere(label: string): void {
  const treffer = [...document.querySelectorAll(BEDIENBAR)].filter((el) => beschriftungVon(el) === label);
  if (treffer.length === 1) markiere(treffer[0]);
}

/* "2" → 2; ohne Probe oder in fremdem Format kein Tab (dann nur Übung). */
function tabNr(station: string | undefined): number | undefined {
  return station !== undefined && /^\d+$/.test(station) ? Number(station) : undefined;
}

/* Übung und Reiter selektieren; false, wenn die Ansicht schon stimmt.
 * Eine Kapitelseite zählt nicht als Tab 1, auch wenn nr undefined ist. */
function selektiere(exercise: string, nr: number | undefined): boolean {
  const route = parseHash(window.location.hash);
  if (
    route.seite === 'uebung' &&
    route.id === exercise &&
    route.kapitel === undefined &&
    (route.nr ?? 1) === (nr ?? 1)
  )
    return false;
  navigiereZuPfad(pfadZuUebung(exercise, nr));
  return true;
}

export function springeZuEreignis(e: SpurEvent): void {
  const exercise = e.context?.exercise;
  const label = e.data?.label;
  const wechselt = exercise !== undefined && selektiere(exercise, tabNr(e.context?.station));
  if (!label) return;
  /* Nach einem Übungs-/Tabwechsel braucht die neue Seite einen Moment zum
   * Rendern (Route -> UebungsSeite -> Reiter/Werk); ohne Wechsel reicht
   * ein Tick, damit der Aufruf konsistent asynchron bleibt. */
  window.setTimeout(() => sucheUndMarkiere(label), wechselt ? 300 : 0);
}
