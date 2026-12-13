/*
 * Eine Szene aufnehmen: Ton vom Mikrofon, Mauszeigerbahn, Klicks und
 * Reglerwerte.
 *
 * Aufbau wie startSpur() in spur/runtime/spur.ts: eine Fabrikfunktion, die
 * über veränderlichen Zustand schließt und ein Objekt zurückgibt — keine
 * Klasse, kein globaler Zustand, und eine Naht (jetzt) für den Test.
 *
 * Aufgezeichnet wird über Listener auf document in der Capture-Phase, wie in
 * spur/ — kein einziges Bauteil der App muss dafür angefasst werden.
 * Ausgenommen ist die Bedienung der Werkzeugfenster selbst: wer während der
 * Aufnahme das Vertonungsfenster verschiebt, will das nicht in der Aufnahme
 * wiedersehen.
 *
 * Der Ton geht als Opus in eine webm — verlustbehaftet und klein (48 kbit/s,
 * rund 6 KB je Sekunde), wie es die Abgabe verlangt. Die Häppchen des
 * MediaRecorders wandern sofort in den Speicher, damit ein Absturz nach vier
 * Minuten nicht vier Minuten kostet.
 */
import type { Speicher } from './speicher';
import type { Ereignis, Startzustand, Zeigerbahn } from './typen';
import { packeBahn } from './zeitachse';
import { beschreibe, sinnvollesZiel } from './ziel';
import { schnappschuss } from './zustand';
import { baueAus, baueEin } from './zufall';

/* Der Rasterabstand der Zeigerbahn. 10 Punkte je Sekunde reichen: die
 * Wiedergabe interpoliert zwischen den Rasterpunkten, der Zeiger zieht also
 * weich nach, statt zu springen. */
export const ZEIGER_RASTER_MS = 100;
const REGLER_DROSSEL_MS = 100;
const ROLLEN_DROSSEL_MS = 100;
const BLOCK_MS = 3000;
export const TON_TYP = 'audio/webm';

const EIGENE_FENSTER = '.vertonung-fenster, .vertonung-buehne, .feedback-fenster, .chat-fenster, .einstellungen-overlay, .feedback-pin';

export interface AufnahmeOptionen {
  speicher: Speicher;
  /* Zielpfad der Tonspur im Zip, z. B. "szene-1/ton.webm". */
  pfad: string;
  sprache: string;
  seed: number;
  vorhandenerStrom?: MediaStream | null;
  mikrofonFehler?: string;
  beiZeit?: (ms: number) => void;
  beiPegel?: (pegel: number) => void;
  /* Nur für den Test: monotone Uhr in Millisekunden. */
  jetzt?: () => number;
}

export interface Aufnahmeergebnis {
  dauerMs: number;
  ereignisse: Ereignis[];
  zeiger: Zeigerbahn;
  audio?: string;
}

export interface Aufnahme {
  start: Startzustand;
  /* Laufende Zeit der Szene in Millisekunden — die Oberfläche braucht sie,
   * um beim Tastendruck „B" die Ein- und Ausblendzeit einer Folie zu setzen. */
  uhr(): number;
  /* Gesetzt, wenn kein Mikrofon zur Verfügung stand — aufgezeichnet wird
   * trotzdem, nur eben stumm. Die Oberfläche zeigt den Grund an. */
  mikrofonFehler?: string;
  pausiert(): boolean;
  pausiere(): void;
  setzeFort(): void;
  beende(): Promise<Aufnahmeergebnis>;
  abbrechen(): Promise<void>;
}

function istEigenesFenster(node: EventTarget | null): boolean {
  return node instanceof Element && node.closest(EIGENE_FENSTER) !== null;
}

function wertVon(el: Element): string | null {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox' || el.type === 'radio') return null; // deckt der Klick ab
    return el.value;
  }
  if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) return el.value;
  return null;
}

export async function holeMikrofon(): Promise<{ strom: MediaStream } | { fehler: string }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia)
    return { fehler: 'Dieser Browser gibt kein Mikrofon frei (localhost oder HTTPS nötig).' };
  try {
    const strom = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    return { strom };
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : String(e) };
  }
}

export async function starteAufnahme(o: AufnahmeOptionen): Promise<Aufnahme> {
  const jetzt = o.jetzt ?? (() => performance.now());
  const start = schnappschuss(o.seed, o.sprache);
  baueEin(o.seed);

  const ereignisse: Ereignis[] = [];
  const zeigerpunkte: { ms: number; x: number; y: number }[] = [];
  let angehalten = false;
  let beendet = false;
  let vergangen = 0; // Millisekunden vor der aktuellen Laufphase
  let phaseAb = jetzt();
  let letzterRegler = -Infinity;
  let letztesRollen = -Infinity;
  let letzterZeiger = -Infinity;
  let blockNr = 0;

  const uhr = () => (angehalten ? vergangen : vergangen + (jetzt() - phaseAb));

  /* ---- Ton ---- */

  const mikro =
    o.vorhandenerStrom !== undefined
      ? o.vorhandenerStrom !== null
        ? { strom: o.vorhandenerStrom }
        : { fehler: o.mikrofonFehler ?? 'Kein Mikrofon verfügbar.' }
      : await holeMikrofon();
  let rekorder: MediaRecorder | null = null;
  let tonStrom: MediaStream | null = null;
  let tonKontext: AudioContext | null = null;
  let pegelTimer: ReturnType<typeof setInterval> | undefined;

  if ('strom' in mikro) {
    tonStrom = mikro.strom;
    try {
      rekorder = new MediaRecorder(tonStrom, { mimeType: TON_TYP, audioBitsPerSecond: 48000 });
      rekorder.ondataavailable = (e) => {
        if (e.data.size === 0) return;
        const nr = blockNr++;
        void e.data.arrayBuffer().then((puffer) => o.speicher.legeBlock(o.pfad, nr, puffer));
      };
      rekorder.start(BLOCK_MS);
    } catch {
      rekorder = null;
    }

    if (o.beiPegel && typeof AudioContext !== 'undefined') {
      try {
        tonKontext = new AudioContext();
        const messer = tonKontext.createAnalyser();
        messer.fftSize = 512;
        tonKontext.createMediaStreamSource(tonStrom).connect(messer);
        const puffer = new Uint8Array(messer.frequencyBinCount);
        pegelTimer = setInterval(() => {
          messer.getByteTimeDomainData(puffer);
          let spitze = 0;
          for (const v of puffer) spitze = Math.max(spitze, Math.abs(v - 128));
          o.beiPegel?.(Math.min(1, spitze / 128));
        }, 100);
      } catch {
        tonKontext = null;
      }
    }
  }

  const mikrofonFehler = 'fehler' in mikro ? mikro.fehler : rekorder === null && tonStrom !== null ? 'Der Browser kann kein Opus aufnehmen.' : undefined;

  /* ---- Ereignisse ---- */

  const aufKlick = (e: Event) => {
    if (angehalten || istEigenesFenster(e.target)) return;
    if (!(e.target instanceof Element)) return;
    const el = sinnvollesZiel(e.target);
    const rechteck = el.getBoundingClientRect();
    const maus = e as MouseEvent;
    const punkt =
      rechteck.width > 0 && rechteck.height > 0 && Number.isFinite(maus.clientX)
        ? {
            x: Math.min(1, Math.max(0, (maus.clientX - rechteck.left) / rechteck.width)),
            y: Math.min(1, Math.max(0, (maus.clientY - rechteck.top) / rechteck.height)),
          }
        : { x: 0.5, y: 0.5 };
    const ms = uhr();
    /* Der erste Klick setzt die Zeigerposition. Vorher bleibt der Zeiger aus:
     * wo die Maus zu Beginn zufällig lag, gehört nicht zur Erzählung — und
     * ein Zeiger, der von Anfang an irgendwo steht, lenkt nur ab.
     *
     * Nur ein Klick mit echter Position zählt. Ein per Tastatur ausgelöster
     * Klick (Enter oder Leertaste auf einem Knopf) meldet 0/0 und detail 0 —
     * der setzte den Zeiger sonst in die linke obere Ecke. */
    const echtePosition = Number.isFinite(maus.clientX) && (maus.detail > 0 || maus.clientX !== 0 || maus.clientY !== 0);
    if (zeigerpunkte.length === 0 && echtePosition) {
      zeigerpunkte.push({ ms, x: maus.clientX, y: maus.clientY });
      letzterZeiger = ms;
    }
    ereignisse.push({ ms: Math.round(ms), art: 'klick', ...beschreibe(el), x: punkt.x, y: punkt.y });
  };

  const aufWert = (e: Event) => {
    if (angehalten || istEigenesFenster(e.target)) return;
    if (!(e.target instanceof Element)) return;
    const wert = wertVon(e.target);
    if (wert === null) return;
    const ms = uhr();
    /* Beim Ziehen eines Reglers feuert input im Millisekundentakt — gedrosselt
     * aufzeichnen, das change am Ende kommt ungedrosselt hinterher. */
    if (e.type === 'input') {
      if (ms - letzterRegler < REGLER_DROSSEL_MS) return;
      letzterRegler = ms;
    }
    ereignisse.push({ ms: Math.round(ms), art: 'wert', ...beschreibe(e.target), wert });
  };

  const aufRollen = () => {
    if (angehalten) return;
    const ms = uhr();
    if (ms - letztesRollen < ROLLEN_DROSSEL_MS) return;
    letztesRollen = ms;
    ereignisse.push({ ms: Math.round(ms), art: 'rollen', rollenY: window.scrollY });
  };

  const aufSprung = () => {
    if (angehalten) return;
    ereignisse.push({ ms: Math.round(uhr()), art: 'sprung', hash: window.location.hash });
  };

  const aufZeiger = (e: PointerEvent) => {
    /* Erst ab dem ersten Klick — bis dahin gibt es keine Bahn (siehe aufKlick). */
    if (angehalten || zeigerpunkte.length === 0) return;
    const ms = uhr();
    if (ms - letzterZeiger < ZEIGER_RASTER_MS) return;
    letzterZeiger = ms;
    zeigerpunkte.push({ ms, x: e.clientX, y: e.clientY });
  };

  document.addEventListener('click', aufKlick, { capture: true, passive: true });
  document.addEventListener('change', aufWert, { capture: true, passive: true });
  document.addEventListener('input', aufWert, { capture: true, passive: true });
  document.addEventListener('pointermove', aufZeiger, { capture: true, passive: true });
  window.addEventListener('scroll', aufRollen, { capture: true, passive: true });
  window.addEventListener('hashchange', aufSprung);

  let zeitTimer: ReturnType<typeof setInterval> | undefined;
  if (o.beiZeit) zeitTimer = setInterval(() => o.beiZeit?.(uhr()), 200);

  const raeumeAuf = () => {
    document.removeEventListener('click', aufKlick, true);
    document.removeEventListener('change', aufWert, true);
    document.removeEventListener('input', aufWert, true);
    document.removeEventListener('pointermove', aufZeiger, true);
    window.removeEventListener('scroll', aufRollen, true);
    window.removeEventListener('hashchange', aufSprung);
    if (zeitTimer !== undefined) clearInterval(zeitTimer);
    if (pegelTimer !== undefined) clearInterval(pegelTimer);
    for (const spur of tonStrom?.getTracks() ?? []) spur.stop();
    void tonKontext?.close().catch(() => undefined);
    baueAus();
  };

  const haltRekorderAn = (): Promise<void> =>
    new Promise((fertig) => {
      if (!rekorder || rekorder.state === 'inactive') {
        fertig();
        return;
      }
      rekorder.onstop = () => fertig();
      rekorder.stop();
    });

  return {
    start,
    ...(mikrofonFehler !== undefined ? { mikrofonFehler } : {}),

    uhr: () => Math.round(uhr()),

    pausiert: () => angehalten,

    pausiere() {
      if (angehalten || beendet) return;
      vergangen += jetzt() - phaseAb;
      angehalten = true;
      if (rekorder?.state === 'recording') rekorder.pause();
    },

    setzeFort() {
      if (!angehalten || beendet) return;
      phaseAb = jetzt();
      angehalten = false;
      if (rekorder?.state === 'paused') rekorder.resume();
    },

    async beende() {
      if (beendet) throw new Error('Diese Aufnahme ist bereits beendet.');
      beendet = true;
      const dauerMs = Math.round(uhr());
      if (!angehalten) {
        vergangen = dauerMs;
        angehalten = true;
      }
      await haltRekorderAn();
      raeumeAuf();

      let audio: string | undefined;
      if (rekorder) {
        const groesse = await o.speicher.verschmelzeBloecke(o.pfad, TON_TYP);
        if (groesse > 0) audio = o.pfad;
        else await o.speicher.loescheDatei(o.pfad);
      }

      return {
        dauerMs,
        ereignisse,
        zeiger: packeBahn(zeigerpunkte, ZEIGER_RASTER_MS),
        ...(audio !== undefined ? { audio } : {}),
      };
    },

    async abbrechen() {
      if (beendet) return;
      beendet = true;
      await haltRekorderAn();
      raeumeAuf();
      await o.speicher.verwirfBloecke(o.pfad);
    },
  };
}
