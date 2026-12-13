/*
 * Buch — das Overlay „Erklärung & Hintergrund": eine helle Buchseite über
 * der dunklen Show. Inhalt ist buch.md der Übung; Kapitel-Kicker entstehen
 * über eingebettetes HTML (<h3 data-nr="Kapitel eins">…</h3>).
 * Schließen: Knopf, Escape oder Klick auf den Hintergrund.
 */
import { useEffect } from 'react';
import { Markdown } from '../bloecke/Markdown';
import { t } from '../texte';

export function Buch({ inhalt, zu }: { inhalt: string; zu: () => void }) {
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key === 'Escape') zu();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [zu]);
  return (
    <div
      className="buch"
      onClick={(e) => {
        if (e.target === e.currentTarget) zu();
      }}
    >
      <div className="bs">
        <div className="zu">
          <button className="knopf" onClick={zu} aria-label={t('buch-zurueck-aria')}>
            {t('buch-zurueck')}
          </button>
        </div>
        <Markdown text={inhalt} />
      </div>
    </div>
  );
}
