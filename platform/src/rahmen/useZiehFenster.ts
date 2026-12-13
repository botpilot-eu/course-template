/*
 * Ziehen & Klemmen für frei schwebende Fenster. Aus FeedbackFenster.tsx
 * herausgezogen, weil ChatFenster.tsx dieselbe Geometrie braucht — nur mit
 * anderer Startecke (Feedback oben rechts, Chat unten rechts, damit sich
 * beide Fenster nicht überlappen, wenn sie gleichzeitig offen sind).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const RAND = 12;

export type Pos = { left: number; top: number };
export type Ecke = 'oben-rechts' | 'unten-rechts' | 'mitte-rechts';

function startPos(ecke: Ecke, breite: number, hoehe: number): Pos {
  const b = Math.min(breite, window.innerWidth - RAND * 2);
  const left = Math.max(0, window.innerWidth - b - RAND);
  const top =
    ecke === 'oben-rechts'
      ? RAND
      : ecke === 'mitte-rechts'
        ? Math.max(RAND, (window.innerHeight - hoehe) / 2)
        : Math.max(RAND, window.innerHeight - hoehe - RAND);
  return { left, top };
}

function klemme(pos: Pos, breite: number, hoehe: number): Pos {
  const maxL = Math.max(0, window.innerWidth - breite);
  const maxT = Math.max(0, window.innerHeight - hoehe);
  return {
    left: Math.min(Math.max(0, pos.left), maxL),
    top: Math.min(Math.max(0, pos.top), maxT),
  };
}

/*
 * breiteSchaetzung/hoeheSchaetzung sind nur die Vorabschätzung fürs erste
 * Malen (bevor offsetWidth/offsetHeight bekannt sind); useLayoutEffect
 * korrigiert das synchron vor dem ersten Paint mit den echten Maßen, es
 * gibt also kein sichtbares Springen.
 */
export function useZiehFenster(ecke: Ecke, breiteSchaetzung: number, hoeheSchaetzung: number) {
  const fensterRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Pos>(() => startPos(ecke, breiteSchaetzung, hoeheSchaetzung));
  const ziehen = useRef<{ dx: number; dy: number } | null>(null);
  const [zieht, setZieht] = useState(false);

  useLayoutEffect(() => {
    const el = fensterRef.current;
    if (el) setPos(klemme(startPos(ecke, el.offsetWidth, el.offsetHeight), el.offsetWidth, el.offsetHeight));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const aufResize = () => {
      const el = fensterRef.current;
      if (!el) return;
      setPos((p) => klemme(p, el.offsetWidth, el.offsetHeight));
    };
    window.addEventListener('resize', aufResize);
    return () => window.removeEventListener('resize', aufResize);
  }, []);

  useEffect(() => {
    if (!zieht) return;
    const bewege = (e: PointerEvent) => {
      const z = ziehen.current;
      const el = fensterRef.current;
      if (!z || !el) return;
      const left = e.clientX - z.dx;
      const top = e.clientY - z.dy;
      if (!Number.isFinite(left) || !Number.isFinite(top)) return;
      setPos(klemme({ left, top }, el.offsetWidth, el.offsetHeight));
    };
    const ende = () => {
      ziehen.current = null;
      setZieht(false);
    };
    window.addEventListener('pointermove', bewege);
    window.addEventListener('pointerup', ende);
    window.addEventListener('pointercancel', ende);
    return () => {
      window.removeEventListener('pointermove', bewege);
      window.removeEventListener('pointerup', ende);
      window.removeEventListener('pointercancel', ende);
    };
  }, [zieht]);

  const startZiehen = (e: React.PointerEvent<HTMLElement>) => {
    /* jsdom lässt button oft unset; nur echte Nebentasten abweisen. */
    if (e.button > 0) return;
    const el = fensterRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Number.isFinite(e.clientX) ? e.clientX : 0;
    const y = Number.isFinite(e.clientY) ? e.clientY : 0;
    ziehen.current = { dx: x - rect.left, dy: y - rect.top };
    setZieht(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* jsdom */
    }
  };

  return { fensterRef, pos, startZiehen };
}
