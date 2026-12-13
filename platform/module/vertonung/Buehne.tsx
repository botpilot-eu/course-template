/*
 * Die Bühne: eine durchlässige Schicht über der ganzen Seite, auf der
 * während der Wiedergabe der Zeiger fährt und die Folien erscheinen.
 *
 * pointer-events: none für die Schicht (Muster:
 * src/platform/rahmen/FeedbackPins.tsx) — sie darf die Klicks, die die
 * Wiedergabe gerade auslöst, nicht abfangen.
 */
import { useEffect, useState } from 'react';
import { beiBuehnenWechsel, holeBuehnenbild } from './buehnenbild';

export function Buehne() {
  const [bild, setBild] = useState(holeBuehnenbild);

  useEffect(() => beiBuehnenWechsel(setBild), []);

  if (!bild.laeuft) return null;

  return (
    <div className="vertonung-buehne" aria-hidden="true">
      {bild.medium && (
        <img className="vertonung-folie" data-art={bild.medium.art} src={bild.medium.url} alt="" />
      )}
      {bild.zeiger && (
        <span
          className="vertonung-zeiger"
          data-klick={bild.klick ? 'ja' : 'nein'}
          style={{ transform: `translate(${bild.zeiger.x}px, ${bild.zeiger.y}px)` }}
        />
      )}
    </div>
  );
}
