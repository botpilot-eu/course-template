/*
 * Reiterleiste — die Stationen mit Nummer, Häkchen (✓) und Schloss (🔒),
 * gruppiert in Kapitel-Reihen. Freie Stationen sind Anker (`#/A/3`),
 * damit Tabs bookmark- und teilbar sind; gesperrte bleiben disabled.
 */
import type { MouseEvent } from 'react';
import { t, tf } from '../texte';
import { pfadZuKapitel, pfadZuUebung } from '../useHashRoute';

function ohneNeuenTab(ev: MouseEvent, dann: () => void) {
  if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
  ev.preventDefault();
  dann();
}

export interface ReiterEintrag {
  nr: number;
  name: string;
  frei: boolean; // anklickbar
  haken: boolean; // erledigt
  schloss: boolean; // gesperrt-Symbol zeigen
  blass: boolean; // optionale Station im Schnellweg
  anhang: boolean; // kapitellos, hinter einem Kapitel — bekommt einen Trennstrich
}

export interface ReiterReihe {
  kapitel?: { nr: string; titel: string };
  eintraege: ReiterEintrag[];
}

export function Reiter({
  uebungId,
  reihen,
  aktiv,
  aufGehe,
  kapitelAktiv,
  aufKapitel,
  extra,
}: {
  uebungId: string;
  reihen: ReiterReihe[];
  /* Stationsnummer der aktiven Station — bei offener Kapitelseite: undefined. */
  aktiv?: number;
  aufGehe: (nr: number) => void;
  /* Nr. des Kapitels, dessen Kapitelseite gerade offen ist. */
  kapitelAktiv?: string;
  aufKapitel: (nr: string) => void;
  /* Optionaler Zusatz-Reiter am Ende der letzten Reihe (z. B. 🗂️ Sortierbrett).
   * aktiv: ja, wenn gerade diese Ansicht offen ist — analog zu den Stationen. */
  extra?: { text: string; aufKlick: () => void; aktiv?: boolean };
}) {
  return (
    <div className="reiterwerk">
      {reihen.map((reihe, i) => (
        <div className="kapitelreihe" key={reihe.kapitel?.nr ?? `reihe-${i}`}>
          {reihe.kapitel && (
            <a
              href={pfadZuKapitel(uebungId, reihe.kapitel.nr)}
              className="kapitelmarke"
              data-an={kapitelAktiv === reihe.kapitel.nr ? 'ja' : 'nein'}
              data-kapitel={reihe.kapitel.nr}
              aria-label={tf('kapitel-aria', { nr: reihe.kapitel.nr, titel: reihe.kapitel.titel })}
              onClick={(ev) => ohneNeuenTab(ev, () => aufKapitel(reihe.kapitel!.nr))}
            >
              <span className="zi">{reihe.kapitel.nr}</span>
              {reihe.kapitel.titel}
            </a>
          )}
          <div className="reiter">
            {reihe.eintraege.map((e) => {
              const inhalt = (
                <>
                  <span className="zi">{e.nr}</span>
                  {e.name}
                  {e.haken ? <span aria-hidden="true"> ✓</span> : ''}
                  {e.schloss ? <span aria-hidden="true"> 🔒</span> : ''}
                </>
              );
              const zusatz = e.haken ? t('reiter-station-erledigt') : e.schloss ? t('reiter-station-gesperrt') : '';
              const attrs = {
                'data-an': aktiv === e.nr ? 'ja' : 'nein',
                'data-blass': e.blass ? 'ja' : 'nein',
                'data-anhang': e.anhang ? 'ja' : 'nein',
                'data-spur-nr': e.nr,
                'aria-label': tf('reiter-station-aria', { nr: e.nr, name: e.name, zusatz }),
              } as const;
              return e.frei ? (
                <a
                  key={e.nr}
                  href={pfadZuUebung(uebungId, e.nr)}
                  {...attrs}
                  aria-current={aktiv === e.nr ? 'page' : undefined}
                  onClick={(ev) => ohneNeuenTab(ev, () => aufGehe(e.nr))}
                >
                  {inhalt}
                </a>
              ) : (
                <button key={e.nr} type="button" {...attrs} disabled>
                  {inhalt}
                </button>
              );
            })}
            {i === reihen.length - 1 && extra && (
              <button data-an={extra.aktiv ? 'ja' : 'nein'} aria-pressed={!!extra.aktiv} onClick={extra.aufKlick}>
                {extra.text}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
