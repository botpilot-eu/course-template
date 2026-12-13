/*
 * Der große Weiter-Knopf mit inhaltlichem Versprechen
 * („Weiter: einen ganzen Text erzeugen"). Schaltet die nächste Station frei.
 */
import { nutzeStation } from '../zustand/StationContext';

export function WeiterKnopf({ text, ziel }: { text: string; ziel?: string }) {
  const { weiter, aufZiel } = nutzeStation();
  return (
    <button
      className="knopf stark gross"
      style={{ marginTop: 16, width: '100%' }}
      onClick={ziel === undefined ? weiter : () => aufZiel(ziel)}
    >
      {text}
    </button>
  );
}
