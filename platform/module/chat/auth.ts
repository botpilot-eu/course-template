/*
 * Kurs-Authentifizierung: Holt mit dem Kurskennwort (course_name) und dem festen
 * API-Schlüssel die Zugangsdaten für den LLM-Zugang vom Lambda-Endpunkt.
 */
import { ChatFehler, type Zugangsdaten } from './typen';

export const AUTH_URL = 'https://c44tn3mg43.execute-api.eu-central-1.amazonaws.com/';
export const AUTH_API_KEY = 'botpilot-global';

export async function holeZugangsdaten(
  kursKennwort: string,
  signal?: AbortSignal,
): Promise<Zugangsdaten> {
  const bereinigt = kursKennwort.trim();
  if (!bereinigt) {
    throw new ChatFehler('Bitte gib ein Kurskennwort ein.');
  }

  let antwort: Response;
  try {
    antwort = await fetch(AUTH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        course_name: bereinigt,
        api_key: AUTH_API_KEY,
      }),
      signal,
    });
  } catch (fehler) {
    if (fehler instanceof DOMException && fehler.name === 'AbortError') {
      throw fehler;
    }
    throw new ChatFehler('Verbindung zum Server fehlgeschlagen.');
  }

  if (!antwort.ok) {
    if (antwort.status === 403 || antwort.status === 401) {
      throw new ChatFehler('Ungültiges Kurskennwort.', antwort.status);
    }
    throw new ChatFehler(`Zugangsdaten konnten nicht geladen werden (${antwort.status}).`, antwort.status);
  }

  let daten: any;
  try {
    daten = await antwort.json();
  } catch {
    throw new ChatFehler('Ungültige Antwort vom Server.');
  }

  const key = typeof daten.api_key === 'string' ? daten.api_key.trim() : '';
  const url =
    typeof daten.url === 'string'
      ? daten.url.trim()
      : typeof daten.openai_url === 'string'
        ? daten.openai_url.trim()
        : '';
  const model = typeof daten.model === 'string' ? daten.model.trim() : undefined;
  const api = typeof daten.api === 'string' ? daten.api.trim() : undefined;

  if (!key) {
    throw new ChatFehler('Kein API-Schlüssel in der Serverantwort gefunden.');
  }

  return {
    key,
    url,
    model,
    api,
  };
}
