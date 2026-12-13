/*
 * Player-Leiste am Kopf des Arbeitsbereichs: ein Ton für die ganze Station,
 * die einzelnen Stellen im Text sind nur noch Icons (bloecke/Ton.tsx).
 * "Alles abspielen" hört auf tonBeiEnde() und geht — je nach naechsterSchritt,
 * das UebungsSeite.tsx anhand des Wegs (Gründlich/Schnellweg) und der Kette
 * berechnet — zur nächsten Station oder Übung weiter, sonst bleibt es stehen.
 */
import { useLayoutEffect, useSyncExternalStore } from 'react';
import {
  tonAbo,
  tonBeiEnde,
  tonBetreteStation,
  tonMerkeKettensprung,
  tonSetzeAllesAbspielen,
  tonSnapshot,
  tonSpiele,
  tonUmschalten,
  type TonEintrag,
} from '../kern/tonSpieler';
import { t } from '../texte';

function alsZeit(sekunden: number): string {
  if (!Number.isFinite(sekunden) || sekunden < 0) return '0:00';
  const ganz = Math.floor(sekunden);
  return `${Math.floor(ganz / 60)}:${String(ganz % 60).padStart(2, '0')}`;
}

function scrolleZuIndex(index: number): void {
  document.querySelector(`[data-ton-index="${index}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export function TonLeiste({ eintraege, naechsterSchritt }: { eintraege: TonEintrag[]; naechsterSchritt?: () => void }) {
  const snap = useSyncExternalStore(tonAbo, tonSnapshot);

  /* useLayoutEffect statt useEffect: läuft vor dem ersten Anstrich dieser
   * Station, sonst blitzt für einen Frame noch der Titel der vorherigen
   * Station auf (der Singleton trägt bis dahin ihren letzten Stand). */
  useLayoutEffect(() => {
    tonBetreteStation(eintraege);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eintraege]);

  useLayoutEffect(
    () =>
      tonBeiEnde(() => {
        const stand = tonSnapshot();
        if (!stand.allesAbspielen) return;
        if (stand.index !== null && stand.index + 1 < stand.eintraege.length) {
          tonSpiele(stand.index + 1);
          scrolleZuIndex(stand.index + 1);
          return;
        }
        if (naechsterSchritt) {
          tonMerkeKettensprung();
          naechsterSchritt();
        }
      }),
    [naechsterSchritt]
  );

  if (eintraege.length === 0) return null;

  const aktuell = snap.index !== null ? snap.eintraege[snap.index] : undefined;
  const anteil = snap.dauer > 0 ? Math.min(1, snap.position / snap.dauer) : 0;

  return (
    <div className="ton-leiste">
      <button
        type="button"
        className="ton-leiste-knopf"
        onClick={tonUmschalten}
        aria-label={snap.spielend ? t('ton-pause-aria') : t('ton-abspielen-aria')}
        aria-pressed={snap.spielend}
      >
        {snap.spielend ? (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <rect x="6" y="5" width="4" height="14" />
            <rect x="14" y="5" width="4" height="14" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <polygon points="6 4 20 12 6 20" />
          </svg>
        )}
      </button>
      <div className="ton-leiste-info">
        <p className="ton-leiste-titel">{aktuell?.titel ?? t('ton-leer')}</p>
        <div className="ton-leiste-balken">
          <div className="ton-leiste-balken-fuellung" style={{ width: `${anteil * 100}%` }} />
        </div>
      </div>
      <p className="ton-leiste-zeit">
        {alsZeit(snap.position)} / {snap.dauer > 0 ? alsZeit(snap.dauer) : (aktuell?.dauer ?? '0:00')}
      </p>
      <label className="ton-leiste-alles">
        <input type="checkbox" checked={snap.allesAbspielen} onChange={(ev) => tonSetzeAllesAbspielen(ev.target.checked)} />
        {t('ton-alles-abspielen')}
      </label>
    </div>
  );
}
