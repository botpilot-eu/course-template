/*
 * Anmeldung des Chat-Moduls an der Plattform (siehe
 * @platform/werkzeuge/registry). Ersetzt die drei Integrationspunkte aus
 * README.md: den Knopf in Kopf.tsx, das Fenster in App.tsx und
 * <ChatEinstellungen/> im Einstellungsdialog.
 *
 * Der auslösende Knopf sitzt in der remountenden UebungsSeite, das Fenster
 * daneben in App.tsx — deshalb liegt „offen" in einstellungen.ts als
 * Modulzustand und nicht als React-State.
 */
import { useEffect, useState } from 'react';
import './stil.css';
import { t } from '@platform/texte';
import type { Werkzeug } from '@platform/werkzeuge/registry';
import { beiChatOffenWechsel, istChatOffen, schalteChat } from './einstellungen';
import { ChatEinstellungen } from './ChatEinstellungen';
import { ChatFenster } from './ChatFenster';

function Knopf() {
  return (
    <button
      type="button"
      className="chat-knopf"
      onClick={() => schalteChat()}
      title={t('chat-oeffnen')}
      aria-label={t('chat-oeffnen')}
    >
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      </svg>
    </button>
  );
}

function Fenster() {
  const [offen, setOffen] = useState(istChatOffen);
  useEffect(() => beiChatOffenWechsel(setOffen), []);
  if (!offen) return null;
  return <ChatFenster />;
}

export const chatWerkzeug: Werkzeug = {
  id: 'chat',
  rang: 30,
  Knopf,
  Fenster,
  Einstellungen: ChatEinstellungen,
  hilfeAbschnitt: true,
  tourSchritte: [{ id: 'chat', selektoren: ['.chat-knopf'] }],
};
