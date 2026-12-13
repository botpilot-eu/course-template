/*
 * Sehr dünner Client für eine OpenAI-kompatible Chat-Completions- bzw. Responses-API.
 * Einziger Runtime-Fetch im Projekt (siehe docs/architecture.md) — bewusst
 * hier isoliert, nicht irgendwo in src/ verstreut.
 */
import { ladeModell, ladeModus, setzeModell } from './einstellungen';
import type { Nachricht } from './typen';
import { ChatFehler } from './typen';

const URL_STANDARD = 'https://api.openai.com/v1';
const PFAD_COMPLETIONS = '/chat/completions';
const PFAD_RESPONSES = '/responses';

/* Feste Vorauswahl: erst die Eval-Variante, dann der Standardname.
 * Ohne Treffer in der Liste und ohne gespeichertes Modell gilt der erste
 * Vorzug als Request-Fallback. */
export const MODELL_VORZUG = ['gpt-5.6-luna-window', 'gpt-5.6-luna'] as const;
export const MODELL_FALLBACK = MODELL_VORZUG[0];

/* Wählt aus einer geladenen Liste: Luna (exakt, dann Teilstring), sonst
 * ein gespeicherter Name, der noch vorkommt, sonst der erste Eintrag.
 * Leere Liste → gespeicherter Name oder MODELL_FALLBACK. */
export function waehleChatModell(liste: string[], gespeichert = ''): string {
  const namen = [...new Set(liste.map((n) => n.trim()).filter(Boolean))];
  const merker = gespeichert.trim();
  if (namen.length === 0) return merker || MODELL_FALLBACK;

  for (const vorzug of MODELL_VORZUG) {
    const exakt = namen.find((n) => n === vorzug);
    if (exakt) return exakt;
  }
  for (const vorzug of MODELL_VORZUG) {
    const nadel = vorzug.toLowerCase();
    const teil = namen.find((n) => n.toLowerCase().includes(nadel));
    if (teil) return teil;
  }
  const luna = namen.find((n) => n.toLowerCase().includes('luna'));
  if (luna) return luna;
  if (merker && namen.includes(merker)) return merker;
  return namen[0];
}

/* Nimmt sowohl eine Basis-URL als auch eine vollständige Endpunkt-URL entgegen. */
export function endpunkt(url: string, modus?: string): string {
  const bereinigt = url.trim().replace(/\/+$/, '');
  const basis = bereinigt || URL_STANDARD;
  if (basis.endsWith(PFAD_COMPLETIONS) || basis.endsWith(PFAD_RESPONSES)) {
    return basis;
  }
  if (modus === 'responses' || basis.includes('/api/proxy/v1')) {
    return `${basis}${PFAD_RESPONSES}`;
  }
  return `${basis}${PFAD_COMPLETIONS}`;
}

/* Basis für /models: eine vollständige Endpunkt-URL wird zurückgestutzt. */
function basisUrl(url: string): string {
  const bereinigt = url.trim().replace(/\/+$/, '') || URL_STANDARD;
  if (bereinigt.endsWith(PFAD_COMPLETIONS)) return bereinigt.slice(0, -PFAD_COMPLETIONS.length);
  if (bereinigt.endsWith(PFAD_RESPONSES)) return bereinigt.slice(0, -PFAD_RESPONSES.length);
  return bereinigt;
}

/* Holt die verfügbaren Modelle (OpenAI-Form: { data: [{ id }] }). Wirft
 * ChatFehler — die Einstellungen verstecken dann die Modellauswahl. */
export async function ladeModelle(key: string, url: string, signal?: AbortSignal): Promise<string[]> {
  let antwort: Response;
  try {
    antwort = await fetch(`${basisUrl(url)}/models`, {
      headers: { Authorization: `Bearer ${key}` },
      signal,
    });
  } catch (fehler) {
    if (fehler instanceof DOMException && fehler.name === 'AbortError') throw fehler;
    throw new ChatFehler('Die Modellliste konnte nicht geladen werden.');
  }
  if (!antwort.ok) {
    throw new ChatFehler(`Die Modellliste konnte nicht geladen werden (${antwort.status}).`, antwort.status);
  }
  let json: any;
  try {
    json = await antwort.json();
  } catch {
    throw new ChatFehler('Die Modellliste enthielt keine gültigen Daten.');
  }
  const roh: any[] = Array.isArray(json?.data)
    ? json.data
    : Array.isArray(json?.models)
      ? json.models
      : Array.isArray(json)
        ? json
        : [];
  const modelle = roh
    .map((eintrag: any) =>
      typeof eintrag === 'string'
        ? eintrag
        : typeof eintrag?.id === 'string'
          ? eintrag.id
          : typeof eintrag?.model === 'string'
            ? eintrag.model
            : '',
    )
    .map((name: string) => name.trim())
    .filter(Boolean);
  return [...new Set(modelle)].sort((a: string, b: string) => a.localeCompare(b));
}

function alsApiNachricht(n: Nachricht) {
  return { role: n.rolle, content: n.inhalt };
}

/* Liest aus einer Fehlerantwort die Meldung der API aus (OpenAI-Form:
 * { error: { message } }) und hängt sie als eigene Zeile hinter den
 * Status-Text — fehlt der Body oder ist kein JSON, bleibt es beim Status. */
async function fehlerdetail(antwort: Response): Promise<string> {
  try {
    const json = await antwort.json();
    const meldung = typeof json?.error === 'string' ? json.error : json?.error?.message;
    return typeof meldung === 'string' && meldung ? `\n${meldung}` : '';
  } catch {
    return '';
  }
}

function istAuthFehler(fehler: unknown): boolean {
  return fehler instanceof ChatFehler && (fehler.status === 401 || fehler.status === 403);
}

/* Ein einzelner Streaming-Versuch mit festem Modell. */
async function* stromeEinmal(
  nachrichten: Nachricht[],
  key: string,
  url: string,
  signal: AbortSignal,
  modell: string,
  modus: string,
): AsyncGenerator<string> {
  const zielUrl = endpunkt(url, modus);
  const istResponsesApi = zielUrl.endsWith(PFAD_RESPONSES) || modus === 'responses';

  const anfrageKoeper = istResponsesApi
    ? {
        model: modell,
        stream: true,
        input: nachrichten.map(alsApiNachricht),
      }
    : {
        model: modell,
        stream: true,
        messages: nachrichten.map(alsApiNachricht),
      };

  let antwort: Response;
  try {
    antwort = await fetch(zielUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(anfrageKoeper),
      signal,
    });
  } catch (fehler) {
    if (fehler instanceof DOMException && fehler.name === 'AbortError') return;
    throw new ChatFehler('Die Anfrage konnte nicht gesendet werden.');
  }

  if (!antwort.ok) {
    throw new ChatFehler(
      `Die Anfrage ist fehlgeschlagen (${antwort.status}).${await fehlerdetail(antwort)}`,
      antwort.status,
    );
  }
  if (!antwort.body) {
    throw new ChatFehler('Die Antwort enthielt keine Daten.');
  }

  const leser = antwort.body.getReader();
  const decoder = new TextDecoder();
  let puffer = '';

  try {
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      puffer += decoder.decode(value, { stream: true });
      const teile = puffer.split('\n\n');
      puffer = teile.pop() ?? '';
      for (const teil of teile) {
        const stueck = ausSseBlock(teil);
        if (stueck !== undefined) yield stueck;
      }
    }
  } catch (fehler) {
    if (fehler instanceof DOMException && fehler.name === 'AbortError') return;
    throw fehler;
  }
}

/* Streamt die Antwort Textstück für Textstück (SSE).
 * Schlägt das gespeicherte Modell mit einem API-Status fehl (nicht 401/403),
 * wird derselbe Request einmal mit MODELL_FALLBACK wiederholt. */
export async function* stromeAntwort(
  nachrichten: Nachricht[],
  key: string,
  url: string,
  signal: AbortSignal,
  optionen?: { modell?: string; modus?: string },
): AsyncGenerator<string> {
  const aktiverModus = optionen?.modus ?? ladeModus();
  const zuerst = (optionen?.modell ?? ladeModell()).trim() || MODELL_FALLBACK;
  const fallbackNutzen = zuerst !== MODELL_FALLBACK;

  let ausgegeben = false;
  try {
    for await (const stueck of stromeEinmal(nachrichten, key, url, signal, zuerst, aktiverModus)) {
      ausgegeben = true;
      yield stueck;
    }
    return;
  } catch (fehler) {
    if (ausgegeben || !fallbackNutzen || istAuthFehler(fehler)) throw fehler;
    if (!(fehler instanceof ChatFehler) || fehler.status === undefined) throw fehler;
  }

  yield* stromeEinmal(nachrichten, key, url, signal, MODELL_FALLBACK, aktiverModus);
  setzeModell(MODELL_FALLBACK);
}

export function ausSseBlock(block: string): string | undefined {
  const zeile = block.split('\n').find((z) => z.startsWith('data:'));
  if (!zeile) return undefined;
  const daten = zeile.slice(5).trim();
  if (daten === '[DONE]' || daten === '') return undefined;
  try {
    const json = JSON.parse(daten);
    if (json.error) {
      const fehlerMsg = typeof json.error === 'string' ? json.error : json.error.message || 'API-Fehler';
      throw new ChatFehler(fehlerMsg);
    }
    if (json.type === 'response.output_text.delta' && typeof json.delta === 'string') {
      return json.delta;
    }
    return json.choices?.[0]?.delta?.content ?? undefined;
  } catch (e) {
    if (e instanceof ChatFehler) throw e;
    /* unvollständiger oder fremder Block — überspringen statt abzubrechen */
    return undefined;
  }
}
