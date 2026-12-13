/*
 * Hilfe — Plattform-Overlay (platformhelp.md), optisch wie Buch.tsx: helle
 * Buchseite über der dunklen Show. Zusätzlich ein "nicht mehr automatisch
 * zeigen"-Schalter, dessen Zustand beim Schließen in hilfe.ts geschrieben
 * wird. Schließen: Knopf, Escape oder Klick auf den Hintergrund.
 *
 * Nach platformhelp.md folgt je registriertem Werkzeug mit hilfeAbschnitt
 * ein <details> aus hilfe-<id>-titel/-text (in rang-Reihenfolge, siehe
 * werkzeuge/registry.ts) — dieselbe Umkehr wie tourSchritte: die Hilfe
 * kennt kein Modul namentlich, ein Werkzeug meldet seinen Erklärtext selbst
 * an. Der Tour-Knopf verschwindet, wenn tourSchritte() nichts anzubieten
 * hat (z. B. im SCORM-Overlay ohne die Rahmen-Selektoren der Plattform).
 */
import { useEffect, useState } from 'react';
import { inhalt } from '../inhalt/lade';
import { Markdown } from '../bloecke/Markdown';
import { setzHilfeGesehen } from '../hilfe';
import { schalteTour, tourSchritte } from '../tour';
import { t } from '../texte';
import { werkzeuge } from '../werkzeuge/registry';

export function Hilfe({ zu }: { zu: () => void }) {
  const [nichtMehr, setNichtMehr] = useState(false);

  const schliessen = () => {
    setzHilfeGesehen(nichtMehr);
    zu();
  };

  const tourStarten = () => {
    schliessen();
    schalteTour(true);
  };

  const hatTour = tourSchritte().length > 0;

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key === 'Escape') schliessen();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nichtMehr]);

  return (
    <div
      className="buch"
      onClick={(e) => {
        if (e.target === e.currentTarget) schliessen();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t('hilfe-titel')}
    >
      <div className="bs">
        <div className="hilfe-zu">
          <label className="hilfe-schalter">
            <input type="checkbox" checked={nichtMehr} onChange={(e) => setNichtMehr(e.target.checked)} />
            <span className="kippe"></span>
            {t('hilfe-nicht-mehr-zeigen')}
          </label>
          <button type="button" className="knopf" onClick={schliessen} aria-label={t('schliessen')}>
            {t('schliessen')}
          </button>
        </div>
        {hatTour && (
          <div className="hilfe-tour-cta">
            <button type="button" className="knopf stark gross" onClick={tourStarten}>
              {t('hilfe-tour-starten')}
            </button>
          </div>
        )}
        <Markdown text={inhalt.platformhelp} />
        {werkzeuge()
          .filter((w) => w.hilfeAbschnitt)
          .map((w) => (
            <details key={w.id}>
              <summary>{t(`hilfe-${w.id}-titel`)}</summary>
              <Markdown text={t(`hilfe-${w.id}-text`)} />
            </details>
          ))}
      </div>
    </div>
  );
}
