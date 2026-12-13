/*
 * Kapitelseite — der Vorspann eines Kapitels: reiner Erzähltext, keine
 * Bedienelemente, kein Auftrag. Anders als das Buch-Overlay (hell, über der
 * Bühne) liegt sie im Fluss der dunklen Bühne — sie ist Orientierung, keine
 * Pflichtlektüre vor dem Loslegen. Der Text darf Sprunglinks zu Stationen
 * enthalten (normale Markdown-Links auf #/<Übung>/<nr>).
 */
import type { Kapitel } from '../inhalt/schema';
import { Markdown } from '../bloecke/Markdown';
import { t } from '../texte';

export function Kapitelseite({ kapitel, zurueck }: { kapitel: Kapitel; zurueck: () => void }) {
  return (
    <div className="kapitelseite">
      <button type="button" className="knopf leise" onClick={zurueck} aria-label={t('kapitel-zurueck-aria')}>
        {t('kapitel-zurueck')}
      </button>
      <div className="kapitelseite-text">
        <Markdown text={kapitel.text} />
      </div>
    </div>
  );
}
