/*
 * Ein Element beschreiben, sodass es später wiedergefunden werden kann:
 * kompakter CSS-Pfad, data-spur-Marke, Beschriftung.
 *
 * Stand bis zur Plattform-Extraktion in feedback.ts. Dort war es am falschen
 * Ort: vertonung/ziel.ts und chat/{kontext,ChatFenster} importierten
 * beschreibeZiel() und sinnvollesZiel() von dort und hingen damit an einem
 * Modul, mit dem sie sonst nichts zu tun haben. Die Funktionen sind reine
 * DOM-Beschreibung und gehören in den Plattformkern.
 *
 * Die Konstanten hießen FEEDBACK_LABEL_MAX / FEEDBACK_PFAD_TIEFE; die Werte
 * sind unverändert, nur der Name folgt jetzt der Zuständigkeit.
 */

export const ZIEL_LABEL_MAX = 500;
export const ZIEL_PFAD_TIEFE = 6;

export function kappeText(text: string, max: number): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed.length > max ? collapsed.slice(0, max) : collapsed;
}

export function kappeMitAuslassung(text: string, max: number): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed.length > max ? `${collapsed.slice(0, max)}...` : collapsed;
}

/* Button/Link statt eines inneren span, damit „Element" das ist, was man
 * meint — analog zu closest() in module/spur/runtime/match.ts. */
const SINNVOLL = 'button, a, [data-spur], input, select, label, [role="button"], .kand .sp2';

export function sinnvollesZiel(el: Element): Element {
  return el.closest(SINNVOLL) ?? el;
}

/* IDs/Klassen in Rise- und Moodle-DOM enthalten oft Zeichen, die in einem
 * Selektor Sonderbedeutung haben (`:`, `{`, `.` in der ID). Unescaped wirft
 * Safari beim querySelector eine SyntaxError („compound expression"). */
function cssIdent(wert: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(wert);
  return wert.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
}

function stueckVon(node: Element): string {
  const tag = node.tagName.toLowerCase();
  if (node.id) return `${tag}#${cssIdent(node.id)}`;
  const spur = node.getAttribute('data-spur');
  if (spur) return `${tag}[data-spur="${cssIdent(spur)}"]`;
  const klassen = Array.from(node.classList)
    .filter((c) => c !== 'feedback-ziel')
    .slice(0, 2)
    .map(cssIdent);
  return klassen.length > 0 ? `${tag}.${klassen.join('.')}` : tag;
}

export function kompakterPfad(el: Element, maxTiefe = ZIEL_PFAD_TIEFE): string {
  const teile: string[] = [];
  let node: Element | null = el;
  for (let i = 0; i < maxTiefe && node && node !== document.body && node !== document.documentElement; i++) {
    teile.unshift(stueckVon(node));
    if (node.id) break;
    node = node.parentElement;
  }
  return teile.join('>');
}

/* Nächste data-spur-Marke am Element oder darüber. Exportiert, weil
 * feedback.ts sie zum Wiederfinden eines Pins ohne Beschriftung braucht. */
export function spurMarke(el: Element): string | undefined {
  let node: Element | null = el;
  for (let i = 0; i < 12 && node; i++, node = node.parentElement) {
    const own = (node as HTMLElement).dataset?.spur;
    if (own !== undefined && own !== '') return own;
  }
  return undefined;
}

export function beschreibeZiel(el: Element): { target: string; mark?: string; label: string } {
  const sinnvoll = sinnvollesZiel(el);
  const aria = sinnvoll.getAttribute('aria-label');
  const title = sinnvoll.getAttribute('title');
  const roh = aria || title || sinnvoll.textContent || sinnvoll.tagName.toLowerCase();
  const mark = spurMarke(sinnvoll);
  return {
    target: kompakterPfad(sinnvoll),
    ...(mark !== undefined ? { mark } : {}),
    label: kappeMitAuslassung(roh, ZIEL_LABEL_MAX) || sinnvoll.tagName.toLowerCase(),
  };
}
