/*
 * Chat-Zugangsdaten + Sichtbarkeits-Zustand. Muster von src/platform/feedback.ts
 * (Modul-Set als Hörerregister, try/catch um jeden localStorage-Zugriff).
 *
 * Schlüssel bewusst OHNE das sonst übliche "modern-"-Präfix: openai_api_key
 * und openai_api_url sind wörtlich vorgegeben, nicht frei gewählt.
 *
 * chatOffen lebt hier und nicht als React-State in App.tsx, weil der
 * auslösende Knopf in Kopf.tsx sitzt — innerhalb von UebungsSeite, die bei
 * jedem Stationswechsel per key={...} remountet — während das Fenster selbst
 * in App.tsx sitzt, damit es Stationswechsel übersteht (siehe ChatFenster.tsx).
 * Eine Hörerregister-Variable überbrückt das, genau wie beiFeedbackWechsel es
 * für den Feedback-Schalter tut.
 */
import type { Zugangsdaten } from './typen';

const KEY_SPEICHER = 'openai_api_key';
const URL_SPEICHER = 'openai_api_url';
const MODELL_SPEICHER = 'openai_api_model';
const MODUS_SPEICHER = 'openai_api_mode';

const hoerer = new Set<() => void>();
let chatOffen = false;
const offenHoerer = new Set<(offen: boolean) => void>();

export function ladeKey(): string {
  try {
    return localStorage.getItem(KEY_SPEICHER) ?? '';
  } catch {
    return '';
  }
}

export function ladeUrl(): string {
  try {
    return localStorage.getItem(URL_SPEICHER) ?? '';
  } catch {
    return '';
  }
}

export function ladeModell(): string {
  try {
    return localStorage.getItem(MODELL_SPEICHER) ?? '';
  } catch {
    return '';
  }
}

export function ladeModus(): string {
  try {
    return localStorage.getItem(MODUS_SPEICHER) ?? '';
  } catch {
    return '';
  }
}

export function setzeKey(wert: string): void {
  try {
    if (wert) localStorage.setItem(KEY_SPEICHER, wert);
    else localStorage.removeItem(KEY_SPEICHER);
  } catch {
    /* privates Surfen o. Ä. */
  }
  for (const fn of hoerer) fn();
}

export function setzeUrl(wert: string): void {
  try {
    if (wert) localStorage.setItem(URL_SPEICHER, wert);
    else localStorage.removeItem(URL_SPEICHER);
  } catch {
    /* privates Surfen o. Ä. */
  }
  for (const fn of hoerer) fn();
}

export function setzeModell(wert: string): void {
  try {
    if (wert) localStorage.setItem(MODELL_SPEICHER, wert);
    else localStorage.removeItem(MODELL_SPEICHER);
  } catch {
    /* privates Surfen o. Ä. */
  }
  for (const fn of hoerer) fn();
}

export function setzeModus(wert: string): void {
  try {
    if (wert) localStorage.setItem(MODUS_SPEICHER, wert);
    else localStorage.removeItem(MODUS_SPEICHER);
  } catch {
    /* privates Surfen o. Ä. */
  }
  for (const fn of hoerer) fn();
}

export function speichereZugangsdaten(daten: Zugangsdaten): void {
  try {
    if (daten.key) localStorage.setItem(KEY_SPEICHER, daten.key);
    else localStorage.removeItem(KEY_SPEICHER);

    if (daten.url) localStorage.setItem(URL_SPEICHER, daten.url);
    else localStorage.removeItem(URL_SPEICHER);

    /* Fehlt model in der Antwort, bleibt das bisherige stehen — der
     * Aufrufer setzt sonst explizit das Luna-Fallback. */
    if (daten.model) localStorage.setItem(MODELL_SPEICHER, daten.model);

    if (daten.api) localStorage.setItem(MODUS_SPEICHER, daten.api);
    else localStorage.removeItem(MODUS_SPEICHER);
  } catch {
    /* privates Surfen o. Ä. */
  }
  for (const fn of hoerer) fn();
}

export function loescheZugangsdaten(): void {
  try {
    localStorage.removeItem(KEY_SPEICHER);
    localStorage.removeItem(URL_SPEICHER);
    localStorage.removeItem(MODELL_SPEICHER);
    localStorage.removeItem(MODUS_SPEICHER);
  } catch {
    /* privates Surfen o. Ä. */
  }
  for (const fn of hoerer) fn();
}

export function istKeyGesetzt(): boolean {
  return ladeKey().trim() !== '';
}

export function chatVerfuegbar(): boolean {
  return true;
}

export function beiChatWechsel(fn: () => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

export function istChatOffen(): boolean {
  return chatOffen;
}

export function schalteChat(offen = !chatOffen): void {
  chatOffen = offen;
  for (const fn of offenHoerer) fn(chatOffen);
}

export function beiChatOffenWechsel(fn: (offen: boolean) => void): () => void {
  offenHoerer.add(fn);
  return () => {
    offenHoerer.delete(fn);
  };
}
