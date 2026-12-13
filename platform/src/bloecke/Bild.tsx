/*
 * Ein Bild im Arbeitsbereich (bild:-Baustein, siehe inhalt/schema.ts). Die
 * Quelle ist ein Pfad relativ zur App (public/, siehe docs/authoring.md);
 * alt: ist Pflicht, damit ein leeres accessible name gar nicht erst entsteht.
 */
export function Bild({ quelle, alt, bu }: { quelle: string; alt: string; bu?: string }) {
  return (
    <figure className="bild">
      <img src={quelle} alt={alt} loading="lazy" />
      {bu && <figcaption>{bu}</figcaption>}
    </figure>
  );
}
