/*
 * Abzweig — die Einladung zu einem optionalen Umweg abseits des Hauptwegs
 * („Vielleicht doch noch etwas Interessantes? … Ja, den Umweg nehmen →").
 */
import { nutzeStation } from '../zustand/StationContext';
import { MarkdownZeile } from '../bloecke/Markdown';

export function Abzweig({ titel, text, knopf, ziel }: { titel: string; text: string; knopf: string; ziel: string }) {
  const { aufZiel } = nutzeStation();
  return (
    <div className="abzweig">
      <b>{titel}</b>
      <p>
        <MarkdownZeile text={text} />
      </p>
      <button className="knopf" style={{ marginTop: 10 }} onClick={() => aufZiel(ziel)}>
        {knopf}
      </button>
    </div>
  );
}
