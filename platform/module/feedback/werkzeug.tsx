/*
 * Anmeldung des Feedback-Moduls an der Plattform (siehe
 * @platform/werkzeuge/registry). Vorher standen diese drei Dinge verteilt in
 * Plattformdateien: der Knopf in Kopf.tsx, das Fenster samt An/Aus-Zustand in
 * App.tsx, das Nachladen der Pins mitten in der Sitzungsverwaltung des
 * Einstellungsdialogs. Jetzt liegen sie beim Modul.
 *
 * Knopf-Markup und Fensterbedingung sind unverändert übernommen.
 */
import { useEffect, useState } from 'react';
import './stil.css';
import { holeSpur } from '@modul/spur/instanz';
import { beiSitzungsdatenWechsel } from '@modul/spur/ereignisse';
import { t } from '@platform/texte';
import type { Werkzeug } from '@platform/werkzeuge/registry';
import { beiFeedbackWechsel, ladeFeedbackAn, ladeFeedbacksFuerSitzung, setzFeedbackAn } from './feedback';
import { FeedbackFenster } from './FeedbackFenster';
import { FeedbackPins } from './FeedbackPins';

function Knopf() {
  return (
    <button
      type="button"
      className="feedback-knopf"
      onClick={() => setzFeedbackAn(!ladeFeedbackAn())}
      title={t('feedback-titel')}
      aria-label={t('feedback-titel')}
    >
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    </button>
  );
}

function Fenster() {
  const [an, setAn] = useState(ladeFeedbackAn);
  useEffect(() => beiFeedbackWechsel(setAn), []);
  if (!an) return null;
  return (
    <>
      <FeedbackPins />
      <FeedbackFenster />
    </>
  );
}

/* Die Pins liegen als spur-Ereignisse in dessen IndexedDB. Nach jedem
 * Sitzungswechsel, Import oder Löschen müssen sie neu eingelesen werden —
 * vorher tat das spurs Datenladung direkt, jetzt sagt sie es nur an. Das
 * Abo hat die Lebensdauer des Moduls, wie der frühere feste Aufruf. */
beiSitzungsdatenWechsel(() => {
  void ladeFeedbacksFuerSitzung(holeSpur()?.status().session);
});

export const feedbackWerkzeug: Werkzeug = {
  id: 'feedback',
  rang: 10,
  Knopf,
  Fenster,
  hilfeAbschnitt: true,
  tourSchritte: [{ id: 'feedback', selektoren: ['.feedback-knopf'] }],
};
