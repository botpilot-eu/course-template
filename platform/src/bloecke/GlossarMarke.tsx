/*
 * Dreieck hinter einem Glossarbegriff. Hovern öffnet die Hintbox, Klick
 * schließt (useHinweis). Die Box hängt per Portal an document.body, weil
 * .show overflow:hidden sonst abschneiden würde.
 */
import { createContext, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useHinweis } from '../kern/useHinweis';
import { tf } from '../texte';

export const GlossarAktiv = createContext(true);

export function GlossarMarke({ begriff, erklaerung }: { begriff: string; erklaerung: string }) {
  const { offen, ref, klick, oeffneHover, halteHover, verlasseHover } = useHinweis<HTMLSpanElement>();
  const tipRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [bereit, setBereit] = useState(false);

  useLayoutEffect(() => {
    if (!offen) {
      setBereit(false);
      return;
    }
    const legen = () => {
      const aus = ref.current;
      const tip = tipRef.current;
      if (!aus || !tip) return;
      const r = aus.getBoundingClientRect();
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;
      let top = r.bottom + 8;
      if (top + th > window.innerHeight - 8) {
        const oben = r.top - th - 8;
        if (oben >= 8) top = oben;
      }
      let left = r.left;
      if (left + tw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - tw - 8);
      if (left < 8) left = 8;
      setPos({ top, left });
      setBereit(true);
    };
    legen();
    window.addEventListener('resize', legen);
    window.addEventListener('scroll', legen, true);
    return () => {
      window.removeEventListener('resize', legen);
      window.removeEventListener('scroll', legen, true);
    };
  }, [offen, erklaerung, ref]);

  return (
    <span ref={ref} className="glossar-huelle" onMouseEnter={oeffneHover} onMouseLeave={verlasseHover}>
      <button
        type="button"
        className="glossar-marke"
        aria-expanded={offen}
        aria-label={tf('glossar-aria', { begriff })}
        onClick={klick}
      >
        <span className="glossar-dreieck" aria-hidden="true" />
      </button>
      {offen &&
        createPortal(
          <GlossarAktiv.Provider value={false}>
            <div
              ref={tipRef}
              className="glossar-tip"
              role="tooltip"
              style={{ top: pos.top, left: pos.left, visibility: bereit ? 'visible' : 'hidden' }}
              onMouseEnter={halteHover}
              onMouseLeave={verlasseHover}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{erklaerung}</ReactMarkdown>
            </div>
          </GlossarAktiv.Provider>,
          document.body
        )}
    </span>
  );
}
