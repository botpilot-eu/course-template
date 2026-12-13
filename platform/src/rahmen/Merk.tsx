/*
 * Merksatz — der gelb gerahmte Kasten „Der Kern der Sache" und seine
 * Kategorien-Geschwister (grund/umgang/besser/gestalt, Farben in platform.css).
 * Die Kicker-Texte kommen aus texte.yaml (merk-kicker).
 */
import type { MerkArt } from '../inhalt/schema';
import { t } from '../texte';
import { MarkdownZeile } from '../bloecke/Markdown';

export function Merk({ art, text, titel }: { art: MerkArt; text: string; titel?: string }) {
  return (
    <div className="merk" data-art={art}>
      <div className="mt">{titel ?? t(`merk-kicker.${art}`)}</div>
      <p>
        <MarkdownZeile text={text} />
      </p>
    </div>
  );
}
