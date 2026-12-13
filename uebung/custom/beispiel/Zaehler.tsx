/*
 * beispiel/zaehler — ein bewusst kleiner eigener Baustein als Vorlage.
 *
 * Ein eigener Baustein ist eine React-Komponente, die genau ein Prop
 * bekommt: `params`, das Objekt unter `params:` in der tab.yaml (Dateiverweise
 * { datei: … } sind dann schon aufgelöst). Die Plattform prüft params nicht —
 * der Baustein muss mit fehlenden Werten selbst zurechtkommen.
 *
 * Was ein Baustein von der Plattform bekommt (alles aus '@platform'):
 *
 *   nutzeStation().melde('<signal>')   hakt den Auftrag mit signal: <signal> ab
 *   nutzeStation().widerrufe('<signal>') nimmt das Häkchen wieder weg
 *   nutzeStation().erledigt            sind alle Aufträge erfüllt?
 *   nutzeTabWert('<name>', start)      wie useState, aber im Browser
 *                                      gespeichert (überlebt Neuladen) und
 *                                      mit anderen Bausteinen der Station geteilt
 *   Markdown                           Markdown-Text darstellen
 *
 * Anmelden: custom/<uebungsverzeichnis>/index.ts exportiert `bloecke` mit
 * Name → Komponente (siehe custom/B-anwenden/index.ts). Der Name ist frei;
 * die Form <gruppe>/<name> hält Bausteine verschiedener Übungen auseinander.
 *
 * Die Klickaufzeichnung (spur.yaml, Ereignis "counter") erkennt die Klicks
 * an der Klasse .zaehler — wer die Klasse umbenennt, passt spur.yaml an.
 */
import './stil.css';
import { Markdown, nutzeStation, nutzeTabWert } from '@platform';

interface ZaehlerParams {
  beschriftung?: string;
  ziel?: number;
  geschafft?: string;
}

export function Zaehler({ params }: { params: Record<string, unknown> }) {
  const { beschriftung = 'Klick', ziel = 3, geschafft } = params as ZaehlerParams;
  const { melde } = nutzeStation();
  const [anzahl, setAnzahl] = nutzeTabWert('zaehler-anzahl', 0);

  const klick = () => {
    const neu = anzahl + 1;
    setAnzahl(neu);
    if (neu >= ziel) melde('gezaehlt');
  };

  return (
    <div className="zaehler">
      <button type="button" className="knopf stark" onClick={klick}>
        {beschriftung}
      </button>
      <span className="zaehler-stand" aria-live="polite">
        {anzahl} / {ziel}
      </span>
      {anzahl >= ziel && geschafft && (
        <div className="zaehler-geschafft">
          <Markdown text={geschafft} />
        </div>
      )}
    </div>
  );
}
