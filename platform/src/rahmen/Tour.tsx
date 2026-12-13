/*
 * Tour — geführter Rundgang, frei schwebendes Fenster wie FeedbackFenster,
 * nur hell (siehe .tour-fenster). Markiert je Schritt ein Element der
 * Seite mit einem Gold-Rahmen (.tour-spotlight); Zurück/Weiter blättert
 * durch tourSchritte() (tour.ts). Lebt in App.tsx, damit ein Stationswechsel
 * während der Tour das Fenster nicht schließt.
 */
import { useEffect, useState } from 'react';
import {
  beiTourSchrittWechsel,
  holeTourSchritt,
  schalteTour,
  tourWeiter,
  tourZurueck,
  tourSchritte,
} from '../tour';
import { t, tf } from '../texte';
import { useZiehFenster } from './useZiehFenster';

const FENSTER_BREITE = 320;
const FENSTER_HOEHE_SCHAETZUNG = 260;
const POLSTER = 8;

function findeZiel(selektoren: string[]): Element | null {
  for (const s of selektoren) {
    const el = document.querySelector(s);
    if (el) return el;
  }
  return null;
}

export function Tour() {
  const { fensterRef, pos, startZiehen } = useZiehFenster('mitte-rechts', FENSTER_BREITE, FENSTER_HOEHE_SCHAETZUNG);
  const [schritt, setSchritt] = useState(holeTourSchritt);
  const [rechteck, setRechteck] = useState<DOMRect | null>(null);

  useEffect(() => beiTourSchrittWechsel(setSchritt), []);

  useEffect(() => {
    const s = tourSchritte()[schritt];
    const aktualisieren = () => {
      const el = findeZiel(s.selektoren);
      setRechteck(el ? el.getBoundingClientRect() : null);
    };
    const ziel = findeZiel(s.selektoren);
    if (ziel && typeof ziel.scrollIntoView === 'function') {
      ziel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    aktualisieren();
    /* Nachschlag, weil scrollIntoView asynchron animiert und ein per
     * hashchange nachgeladener Stationswechsel (schalteTour bei Erstbesuch
     * auf der Übersicht) das Ziel erst kurz danach ins DOM bringt. */
    const nachschlag = setTimeout(aktualisieren, 360);
    window.addEventListener('scroll', aktualisieren, true);
    window.addEventListener('resize', aktualisieren);
    return () => {
      clearTimeout(nachschlag);
      window.removeEventListener('scroll', aktualisieren, true);
      window.removeEventListener('resize', aktualisieren);
    };
  }, [schritt]);

  const s = tourSchritte()[schritt];
  const letzterSchritt = schritt === tourSchritte().length - 1;

  return (
    <>
      {rechteck && (
        <div
          className="tour-spotlight"
          aria-hidden="true"
          style={{
            top: rechteck.top - POLSTER,
            left: rechteck.left - POLSTER,
            width: rechteck.width + POLSTER * 2,
            height: rechteck.height + POLSTER * 2,
          }}
        />
      )}
      <div
        ref={fensterRef}
        className="tour-fenster"
        role="region"
        aria-label={t('tour-titel')}
        style={{ left: pos.left, top: pos.top, right: 'auto' }}
      >
        <div className="tour-griff" onPointerDown={startZiehen}>
          <div className="tour-titel-gruppe">
            <h3>{t('tour-titel')}</h3>
            <span className="tour-zaehler">
              {tf('tour-schritt-zaehler', { n: schritt + 1, m: tourSchritte().length })}
            </span>
          </div>
          <button
            type="button"
            className="tour-schliessen"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => schalteTour(false)}
            aria-label={t('schliessen')}
            title={t('schliessen')}
          >
            ✕
          </button>
        </div>
        <div className="tour-nav">
          <button type="button" className="knopf" onClick={tourZurueck} disabled={schritt === 0}>
            {t('tour-zurueck')}
          </button>
          <button type="button" className="knopf stark" onClick={letzterSchritt ? () => schalteTour(false) : tourWeiter}>
            {letzterSchritt ? t('tour-fertig') : t('tour-weiter')}
          </button>
        </div>
        <div className="tour-koerper">
          <h4>{t(`tour-${s.id}-titel`)}</h4>
          <p>{t(`tour-${s.id}-text`)}</p>
        </div>
      </div>
    </>
  );
}
