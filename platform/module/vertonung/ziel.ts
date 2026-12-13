/*
 * Element → Beschreibung → Element. Das ist die Stelle, an der eine
 * Wiedergabe steht oder fällt: ein Klick auf einen Knopf muss Wochen später,
 * in einem anderen Browser, denselben Knopf wiederfinden.
 *
 * Die Beschreibung kommt unverändert aus src/platform/feedback.ts
 * (beschreibeZiel: data-spur-Marke, kompakter CSS-Pfad, Beschriftung) — dort
 * gibt es sie schon für die Feedback-Pins.
 *
 * Der Rückweg ist hier aber ein anderer als findeElementFuerFeedback():
 * das nimmt querySelector, also den *ersten* Treffer. Für einen Pin ist ein
 * Treffer daneben ein Schönheitsfehler; für eine Wiedergabe ist er fatal —
 * der kompakte Pfad einer Stationslasche lautet
 * "div>div.show>div.reiterwerk>div.kapitelreihe>div.reiter>a" und passt auf
 * *alle* Laschen. Die Wiedergabe klickte damit still auf Station 1 statt auf
 * Station 2. Deshalb wird hier über alle Treffer aufgelöst und in dieser
 * Reihenfolge entschieden:
 *
 *   1. data-spur-Marke, wenn sie eindeutig ist — der vom Autor gesetzte Anker.
 *   2. Pfad, wenn er eindeutig ist.
 *   3. Pfad + Beschriftung, wenn die Beschriftung genau einen Treffer trägt.
 *   4. Pfad + aufgezeichnete Position in der Trefferliste.
 *   5. Beschriftung allein, wenn sie im ganzen Dokument eindeutig ist —
 *      dieser Anlauf rettet die Szene, wenn zwischen Aufnahme und Wiedergabe
 *      eine CSS-Klasse umbenannt wurde.
 *
 * Die Beschriftung wird bewusst nur als Unterscheidungsmerkmal benutzt, nie
 * als Bedingung: Beschriftungen ändern sich während der Bedienung („aus" →
 * „an"), ein eindeutiger Pfadtreffer bleibt trotzdem richtig.
 */
import { beschreibeZiel, kappeMitAuslassung, sinnvollesZiel } from '@platform/kern/ziel';

export interface Zielangabe {
  marke?: string;
  ziel?: string;
  beschriftung?: string;
  /* Position unter allen Elementen, auf die derselbe Pfad passt — der letzte
   * Ausweg bei mehreren gleich beschrifteten Geschwistern (etwa den Fächern
   * einer Sortierbrett-Karte). */
  nr?: number;
}

const BEDIENBAR = 'button, a, [data-spur], input, select, label, [role="button"]';

function textVon(el: Element): string {
  const roh = el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '';
  return kappeMitAuslassung(roh, 500);
}

function treffer(auswahl: string | undefined): Element[] {
  if (!auswahl) return [];
  try {
    return [...document.querySelectorAll(auswahl)];
  } catch {
    return []; // ein Pfad aus einer alten Aufnahme muss kein gültiger Selektor mehr sein
  }
}

function maskiere(wert: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(wert);
  return wert.replace(/["\\]/g, '\\$&');
}

export function beschreibe(el: Element): Zielangabe {
  const sinnvoll = sinnvollesZiel(el);
  const b = beschreibeZiel(sinnvoll);
  const geschwister = treffer(b.target);
  const nr = geschwister.indexOf(sinnvoll);
  return {
    ...(b.mark !== undefined ? { marke: b.mark } : {}),
    ziel: b.target,
    beschriftung: b.label,
    ...(nr > 0 ? { nr } : {}),
  };
}

export function finde(z: Zielangabe): Element | null {
  if (z.marke) {
    const nachMarke = treffer(`[data-spur="${maskiere(z.marke)}"]`);
    if (nachMarke.length === 1) return nachMarke[0];
  }

  const nachPfad = treffer(z.ziel);
  if (nachPfad.length === 1) return nachPfad[0];

  const gesucht = z.beschriftung?.trim();

  if (nachPfad.length > 1) {
    if (gesucht) {
      const passend = nachPfad.filter((el) => textVon(el) === gesucht);
      if (passend.length === 1) return passend[0];
    }
    if (z.nr !== undefined && z.nr < nachPfad.length) return nachPfad[z.nr];
    /* Mehrdeutig und nicht aufzulösen: lieber nichts klicken als das
     * Falsche. Die Oberfläche markiert das Ereignis als verloren. */
    return null;
  }

  if (!gesucht) return null;
  const nachText = [...document.querySelectorAll(BEDIENBAR)].filter((el) => textVon(el) === gesucht);
  return nachText.length === 1 ? nachText[0] : null;
}

export { sinnvollesZiel };
