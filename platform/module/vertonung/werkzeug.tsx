/*
 * Anmeldung des Vertonungs-Moduls an der Plattform (siehe
 * @platform/werkzeuge/registry). Ersetzt die drei Berührungspunkte, die
 * README.md nennt: das Mikrofon-Symbol in Kopf.tsx und den Fensterblock in
 * App.tsx. Der dritte, die CSS-Sektion, wandert in stil.css.
 *
 * Fenster und Bühne hängen bewusst neben der Route und nicht in der
 * Übungsseite: eine Szene darf über Stationsgrenzen laufen, und
 * UebungsSeite remountet bei jedem Wechsel.
 */
import { useEffect, useState } from 'react';
import './stil.css';
import { t } from '@platform/texte';
import type { Werkzeug } from '@platform/werkzeuge/registry';
import { beiVertonungWechsel, ladeVertonungAn, setzVertonungAn } from './einstellungen';
import { Buehne } from './Buehne';
import { VertonungFenster } from './VertonungFenster';

function Knopf() {
  return (
    <button
      type="button"
      className="vertonung-knopf"
      onClick={() => setzVertonungAn(!ladeVertonungAn())}
      title={t('vertonung-titel')}
      aria-label={t('vertonung-titel')}
    >
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="22" />
      </svg>
    </button>
  );
}

function Fenster() {
  const [an, setAn] = useState(ladeVertonungAn);
  useEffect(() => beiVertonungWechsel(setAn), []);
  if (!an) return null;
  return (
    <>
      <VertonungFenster />
      <Buehne />
    </>
  );
}

export const vertonungWerkzeug: Werkzeug = {
  id: 'vertonung',
  rang: 20,
  Knopf,
  Fenster,
  hilfeAbschnitt: true,
};
