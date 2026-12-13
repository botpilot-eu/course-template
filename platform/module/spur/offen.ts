/*
 * Datenspende: Fenster-Zustand und die Einladung am Übungsende.
 *
 * Muster von module/chat/einstellungen.ts (Modul-Set als Hörerregister,
 * try/catch um jeden Speicherzugriff) und module/spur/verfolgung.ts.
 *
 * Zwei Speicher, zwei Lebensdauern:
 *  - `datenspende-nie-fragen` (localStorage, über speicher() also je App
 *    dauerhaft): der harte Opt-out — "Nicht mehr fragen".
 *  - `datenspende-eingeladen` (sessionStorage, ohne Präfix): "in dieser
 *    Sitzung schon eingeladen" — gilt je Browser-Tab und überlebt einen
 *    Reload, aber nicht das Schließen des Tabs. Das ist genau die
 *    Lebensdauer, die "einmalige Einladung je Sitzung" meint, anders als
 *    der dauerhafte Opt-out oben.
 *
 * offen (das Verwaltungsfenster) lebt hier und nicht als React-State in
 * App.tsx, weil der Knopf in Kopf.tsx sitzt — innerhalb von UebungsSeite,
 * die bei jedem Stationswechsel remountet —, während Fenster und Einladung
 * in App.tsx sitzen und einen Stationswechsel überstehen müssen.
 */
import { speicher } from '@platform/konfig';
import { beiUebungErledigt } from '@platform/kern/erledigt';
import { holeSpur } from './instanz';

const NIE_FRAGEN_SPEICHER = () => speicher('datenspende-nie-fragen');
const EINGELADEN_SPEICHER = 'datenspende-eingeladen';

/* ---- Fenster ---- */

const offenHoerer = new Set<(offen: boolean) => void>();
let offen = false;

export function istDatenspendeOffen(): boolean {
  return offen;
}

export function schalteDatenspende(offenNeu = !offen): void {
  offen = offenNeu;
  if (offenNeu) schliesseEinladung();
  for (const fn of offenHoerer) fn(offen);
}

export function beiDatenspendeOffenWechsel(fn: (offen: boolean) => void): () => void {
  offenHoerer.add(fn);
  return () => {
    offenHoerer.delete(fn);
  };
}

/* ---- Opt-out ---- */

export function istDatenspendeNieFragen(): boolean {
  try {
    return localStorage.getItem(NIE_FRAGEN_SPEICHER()) === 'ja';
  } catch {
    return false;
  }
}

export function setzeDatenspendeNieFragen(): void {
  try {
    localStorage.setItem(NIE_FRAGEN_SPEICHER(), 'ja');
  } catch {
    /* privates Surfen o. Ä. */
  }
  schliesseEinladung();
}

/* ---- Einladung ---- */

const einladungHoerer = new Set<(sichtbar: boolean) => void>();
let einladungSichtbar = false;

function schonEingeladenDiesSitzung(): boolean {
  try {
    return sessionStorage.getItem(EINGELADEN_SPEICHER) === 'ja';
  } catch {
    return false;
  }
}

function merkeEingeladen(): void {
  try {
    sessionStorage.setItem(EINGELADEN_SPEICHER, 'ja');
  } catch {
    /* privates Surfen o. Ä. */
  }
}

export function istEinladungSichtbar(): boolean {
  return einladungSichtbar;
}

export function beiEinladungWechsel(fn: (sichtbar: boolean) => void): () => void {
  einladungHoerer.add(fn);
  return () => {
    einladungHoerer.delete(fn);
  };
}

export function schliesseEinladung(): void {
  if (!einladungSichtbar) return;
  einladungSichtbar = false;
  for (const fn of einladungHoerer) fn(false);
}

/*
 * Prüft, ob die Einladung jetzt erscheinen darf, und zeigt sie ggf.:
 * Aufzeichnung an, mindestens ein Ereignis aufgezeichnet, kein Opt-out,
 * diese Sitzung noch nicht eingeladen. Ohne gesetzte spur-Instanz passiert
 * nichts — dieselbe stille Haltung wie überall sonst bei holeSpur().
 */
export function ladeDatenspendeEin(): void {
  if (istDatenspendeNieFragen()) return;
  if (schonEingeladenDiesSitzung()) return;
  const spur = holeSpur();
  if (!spur) return;
  const status = spur.status();
  if (!status.active || status.recorded === 0) return;
  einladungSichtbar = true;
  merkeEingeladen();
  for (const fn of einladungHoerer) fn(true);
}

/* Angemeldet, sobald dieses Modul geladen wird (siehe werkzeug.tsx) — die
 * Plattform kennt spur nicht namentlich und ruft darum nur diesen
 * Hörer-Aufruf auf (kern/erledigt.ts), nicht ladeDatenspendeEin() direkt. */
beiUebungErledigt(() => ladeDatenspendeEin());
