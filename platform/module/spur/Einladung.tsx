/*
 * Die Einladung am Übungsende: ein ruhiger Streifen, kein Modal, kein
 * Overlay über dem Inhalt — siehe offen.ts für die Bedingungen, unter denen
 * sie erscheint (Aufzeichnung an, Ereignisse vorhanden, kein Opt-out, diese
 * Sitzung noch nicht eingeladen).
 */
import { useEffect, useState } from 'react';
import { t } from '@platform/texte';
import {
  beiEinladungWechsel,
  istEinladungSichtbar,
  schalteDatenspende,
  schliesseEinladung,
  setzeDatenspendeNieFragen,
} from './offen';

export function Einladung() {
  const [sichtbar, setSichtbar] = useState(istEinladungSichtbar);
  useEffect(() => beiEinladungWechsel(setSichtbar), []);

  if (!sichtbar) return null;

  return (
    <div className="datenspende-einladung" role="status">
      <p>{t('datenspende-einladung-text')}</p>
      <div className="datenspende-einladung-aktionen">
        <button type="button" className="knopf stark" onClick={() => schalteDatenspende(true)}>
          {t('datenspende-senden')}
        </button>
        <button type="button" className="knopf leise" onClick={schliesseEinladung}>
          {t('datenspende-einladung-spaeter')}
        </button>
        <button type="button" className="knopf leise" onClick={setzeDatenspendeNieFragen}>
          {t('datenspende-einladung-nie')}
        </button>
      </div>
    </div>
  );
}
