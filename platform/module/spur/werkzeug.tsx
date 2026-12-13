/*
 * Anmeldung von spur an der Plattform (siehe @platform/werkzeuge/registry).
 * Vorher hatte spur kein Symbol und kein Fenster — nur einen Abschnitt im
 * Einstellungsdialog (SpurEinstellungen.tsx). Das versteckte Feature heißt
 * jetzt "Datenspende": eigenes Symbol mit sichtbarem Aufzeichnungszustand,
 * eigenes Verwaltungsfenster (DatenspendeFenster.tsx) samt Einladung am
 * Übungsende (Einladung.tsx). Der Einstellungsdialog kennt spur nicht mehr.
 *
 * rang bleibt 5 — die Reihenfolge in Kopfleiste, Tour und (früher)
 * Einstellungsdialog stand schon immer vor dem Chat.
 *
 * Werkzeug-Id wechselt von 'spur' zu 'datenspende': hilfeAbschnitt und
 * tourSchritte leiten ihre Textschlüssel aus der Id ab
 * (hilfe-datenspende-*, tour-datenspende-*) — die Id ist sonst nirgends
 * außer als React-key verwendet.
 */
import { useEffect, useState } from 'react';
import './stil.css';
import { t } from '@platform/texte';
import type { Werkzeug } from '@platform/werkzeuge/registry';
import { holeSpur } from './instanz';
import { beiVerfolgungWechsel, ladeVerfolgungAn } from './verfolgung';
import { beiDatenspendeOffenWechsel, istDatenspendeOffen, schalteDatenspende } from './offen';
import { DatenspendeFenster } from './DatenspendeFenster';
import { Einladung } from './Einladung';

function Knopf() {
  const spur = holeSpur();
  const [aktiv, setAktiv] = useState(() => spur?.status().active ?? ladeVerfolgungAn());
  useEffect(() => beiVerfolgungWechsel(setAktiv), []);
  if (!spur) return null;

  return (
    <button
      type="button"
      className={`datenspende-knopf ${aktiv ? 'datenspende-aktiv' : 'datenspende-pausiert'}`}
      onClick={() => schalteDatenspende()}
      title={aktiv ? t('datenspende-oeffnen-an') : t('datenspende-oeffnen-aus')}
      aria-label={aktiv ? t('datenspende-oeffnen-an') : t('datenspende-oeffnen-aus')}
    >
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z" />
      </svg>
      <span className="datenspende-punkt" aria-hidden="true" />
    </button>
  );
}

function Fenster() {
  const [offen, setOffen] = useState(istDatenspendeOffen);
  useEffect(() => beiDatenspendeOffenWechsel(setOffen), []);
  return (
    <>
      <Einladung />
      {offen && <DatenspendeFenster zu={() => schalteDatenspende(false)} />}
    </>
  );
}

export const spurWerkzeug: Werkzeug = {
  id: 'datenspende',
  rang: 5,
  Knopf,
  Fenster,
  hilfeAbschnitt: true,
  tourSchritte: [{ id: 'datenspende', selektoren: ['.datenspende-knopf'] }],
};
