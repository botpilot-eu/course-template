/*
 * "Ansehen" — die aufgezeichneten Ereignisse der aktiven Sitzung als Liste,
 * mit Sprung zur Stelle im Geschehen (siehe springen.ts). Aufklappbar im
 * Datenspende-Fenster, damit das Fenster ohne Interesse an den Rohdaten
 * kurz bleibt.
 *
 * Nutzt buildExport() statt read(): das liefert Ereignis-Id ->
 * Beschreibung gleich mit (der Katalog reist im Export mit, siehe
 * runtime/report.ts), ohne dass dieses Modul den Katalog selbst kennen
 * müsste — den bekommt nur startSpur() bei der App.
 */
import { useEffect, useState } from 'react';
import { t } from '@platform/texte';
import { holeSpur } from './instanz';
import { kannSpringen, springeZuEreignis } from './springen';
import type { SpurExport } from './types';

const ANZEIGE_MAX = 200;

export function DatenspendeListe({
  sessionId,
  aktualisierung,
}: {
  sessionId: string;
  /* Zähler des Fensters: wächst er (neue Ereignisse), liest die Liste neu. */
  aktualisierung?: number;
}) {
  const [daten, setDaten] = useState<SpurExport | null>(null);

  useEffect(() => {
    let lebendig = true;
    const spur = holeSpur();
    if (!spur) return;
    spur.buildExport({ session: sessionId }).then((d) => {
      if (lebendig) setDaten(d);
    });
    return () => {
      lebendig = false;
    };
  }, [sessionId, aktualisierung]);

  if (!daten || daten.events.length === 0) {
    return <p className="einstellungen-intro">{t('datenspende-sitzung-leer')}</p>;
  }

  const beschreibungen = new Map(daten.catalog.events.map((e) => [e.id, e.description]));
  const juengsteZuerst = [...daten.events].reverse().slice(0, ANZEIGE_MAX);

  return (
    <ul className="datenspende-liste">
      {juengsteZuerst.map((e) => (
        <li key={e.id ?? `${e.session}-${e.n}`} className="datenspende-eintrag">
          <span className="datenspende-zeit">{new Date(e.time).toLocaleTimeString()}</span>
          <span className="datenspende-ereignis">
            {e.data.label ?? beschreibungen.get(e.event) ?? e.event}
          </span>
          {e.context.station && <span className="datenspende-station">{e.context.station}</span>}
          {kannSpringen(e) && (
            <button type="button" className="knopf leise" onClick={() => springeZuEreignis(e)}>
              {t('datenspende-springen')}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
