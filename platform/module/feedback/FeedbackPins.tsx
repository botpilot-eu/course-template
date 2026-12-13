/*
 * Visual Pins overlay for recorded feedback elements.
 * Renders pin icons (📌) on top of target DOM elements that have active feedback.
 * Clicking a pin opens the feedback dialog to edit or clear the feedback.
 */
import { useEffect, useState } from 'react';
import {
  beiFeedbackListeWechsel,
  holeAktiveFeedbacks,
  oeffneFeedbackEditor,
  type FeedbackEintrag,
} from './feedback';

interface PinPos {
  eintrag: FeedbackEintrag;
  el: Element;
  top: number;
  left: number;
}

function maskiereWert(val: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(val);
  }
  return val.replace(/["\\]/g, '\\$&');
}

export function FeedbackPins() {
  const [pins, setPins] = useState<PinPos[]>([]);

  useEffect(() => {
    const aktualisierePins = () => {
      const aktive = holeAktiveFeedbacks();
      const ergebnis: PinPos[] = [];

      for (const eintrag of aktive) {
        let targetEl: Element | null = null;
        if (eintrag.mark) {
          try {
            targetEl = document.querySelector(`[data-spur="${maskiereWert(eintrag.mark)}"]`);
          } catch {
            /* selector fallback */
          }
        }
        if (!targetEl && eintrag.target) {
          try {
            targetEl = document.querySelector(eintrag.target);
          } catch {
            /* invalid selector fallback */
          }
        }
        if (targetEl && targetEl.isConnected) {
          const rect = targetEl.getBoundingClientRect();
          /* Only display pins for visible elements */
          if (rect.width > 0 || rect.height > 0) {
            ergebnis.push({
              eintrag,
              el: targetEl,
              top: Math.max(4, rect.top - 8),
              left: Math.max(4, rect.right - 14),
            });
          }
        }
      }
      setPins(ergebnis);
    };

    aktualisierePins();

    const enthoerer = beiFeedbackListeWechsel(aktualisierePins);
    window.addEventListener('resize', aktualisierePins);
    window.addEventListener('scroll', aktualisierePins, true);
    window.addEventListener('hashchange', aktualisierePins);

    const observer = new MutationObserver(aktualisierePins);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    return () => {
      enthoerer();
      window.removeEventListener('resize', aktualisierePins);
      window.removeEventListener('scroll', aktualisierePins, true);
      window.removeEventListener('hashchange', aktualisierePins);
      observer.disconnect();
    };
  }, []);

  if (pins.length === 0) return null;

  return (
    <div className="feedback-pins-layer">
      {pins.map(({ eintrag, el, top, left }) => (
        <button
          key={eintrag.id}
          type="button"
          className={`feedback-pin ${eintrag.akzeptiert ? 'akzeptiert' : ''}`}
          style={{ top: `${top}px`, left: `${left}px` }}
          title={eintrag.akzeptiert ? `Feedback (akzeptiert): ${eintrag.text}` : `Feedback: ${eintrag.text}`}
          aria-label={`Feedback bearbeiten: ${eintrag.text}`}
          onClick={(e) => {
            e.stopPropagation();
            oeffneFeedbackEditor(el, eintrag);
          }}
        >
          <span aria-hidden="true">{eintrag.akzeptiert ? '✓' : '📌'}</span>
        </button>
      ))}
    </div>
  );
}
