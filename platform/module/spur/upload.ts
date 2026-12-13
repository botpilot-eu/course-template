/*
 * Anonymer Upload der Datenspende — ein einzelner PUT auf einen S3-Bucket,
 * kein Server, kein Token. Vorlage: uebung/platform/datenspende.md, Zeile
 * 17-26 (dort mit axios). Dieses Repo hat axios nirgends als Abhängigkeit,
 * und module/spur/README.md verspricht "zero runtime dependencies" — darum
 * fetch statt axios, im Stil von module/chat/auth.ts und client.ts.
 *
 * Ohne konfig().datenspende zeigt das Datenspende-Fenster gar keinen
 * Senden-Knopf (siehe DatenspendeFenster.tsx) — sendeSpur() wird dann nie
 * aufgerufen.
 */
import type { Konfiguration } from '@platform/konfig';

export type DatenspendeZiel = NonNullable<Konfiguration['datenspende']>;

export async function sendeSpur(ziel: DatenspendeZiel, dateiname: string, daten: Blob): Promise<void> {
  const url = `https://${ziel.prefix}botpilotfiles.s3.amazonaws.com/input/${ziel.ordner}/${dateiname}`;
  const antwort = await fetch(url, {
    method: 'PUT',
    body: daten,
    headers: { 'Content-Type': daten.type || 'application/json' },
  });
  if (!antwort.ok) {
    throw new Error(`Upload fehlgeschlagen: ${antwort.status} ${antwort.statusText}`);
  }
}
