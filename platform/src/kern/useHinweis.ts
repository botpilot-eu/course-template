/*
 * Hintbox: Hovern öffnet, Verlassen schließt. Klick auf denselben Auslöser
 * schließt sofort und unterdrückt Hover, bis die Maus die Stelle verlässt
 * (sonst würde sie sofort wieder aufgehen). Klick außerhalb oder Escape schließt.
 */
import { useEffect, useRef, useState } from 'react';

const LEAVE_MS = 120;

export function useHinweis<T extends HTMLElement = HTMLElement>() {
  const [offen, setOffen] = useState(false);
  const ref = useRef<T>(null);
  const unterdrueckt = useRef(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>();

  const stopLeave = () => {
    if (leaveTimer.current !== undefined) {
      clearTimeout(leaveTimer.current);
      leaveTimer.current = undefined;
    }
  };

  const oeffneHover = () => {
    if (unterdrueckt.current) return;
    stopLeave();
    setOffen(true);
  };

  /* Bricht den Schließ-Timer ab, ohne zu öffnen — z. B. wenn die Maus
     vom Auslöser über den Wrapper in die Hintbox wandert. */
  const halteHover = () => {
    stopLeave();
  };

  const verlasseHover = () => {
    stopLeave();
    leaveTimer.current = setTimeout(() => {
      leaveTimer.current = undefined;
      if (unterdrueckt.current) {
        unterdrueckt.current = false;
        return;
      }
      setOffen(false);
    }, LEAVE_MS);
  };

  const klick = () => {
    stopLeave();
    setOffen((o) => {
      if (o) {
        unterdrueckt.current = true;
        return false;
      }
      unterdrueckt.current = false;
      return true;
    });
  };

  useEffect(() => {
    if (!offen) return;
    const aussen = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        unterdrueckt.current = false;
        setOffen(false);
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        unterdrueckt.current = false;
        setOffen(false);
      }
    };
    document.addEventListener('pointerdown', aussen);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', aussen);
      window.removeEventListener('keydown', esc);
    };
  }, [offen]);

  useEffect(
    () => () => {
      stopLeave();
    },
    []
  );

  return { offen, ref, klick, oeffneHover, halteHover, verlasseHover };
}
