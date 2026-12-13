/*
 * Kopfbereich — Typzeile · Titel · Untertitel, rechts Buch-Knopf,
 * Einstellungen und Wegwahl (als children). Hinter der Typzeile stehen
 * Pfeile zur vorherigen/nächsten Übung der Kette (uebersicht.yaml).
 *
 * In der Werkzeugleiste stehen fest nur der Hilfe- und der
 * Einstellungsknopf; dazwischen rendern die angemeldeten Werkzeuge ihr
 * Symbol (siehe werkzeuge/registry.ts). Vorher standen hier die Knöpfe für
 * feedback, vertonung und chat namentlich im Markup.
 */
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { inhalt } from '../inhalt/lade';
import type { DirekteinstiegZiel, Uebung } from '../inhalt/schema';
import { MarkdownZeile } from '../bloecke/Markdown';
import { t, tf } from '../texte';
import { schalteHilfe } from '../hilfe';
import { werkzeuge } from '../werkzeuge/registry';
import { navigiereZuUebung } from '../kern/navigiere';

/* Kette-Titel dürfen Inline-HTML tragen (z. B. "<i>tools</i>") — für
 * title/aria-label brauchen wir reinen Text. */
function ohneHtml(text: string): string {
  return text.replace(/<[^>]+>/g, '');
}

function ohneNeuenTab(ev: MouseEvent, dann: () => void) {
  if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
  ev.preventDefault();
  dann();
}

export function Kopf({
  uebung,
  buch,
  aufBuch,
  aufEinstellungen,
  children,
}: {
  uebung: Uebung;
  buch?: DirekteinstiegZiel;
  aufBuch?: () => void;
  aufEinstellungen?: () => void;
  children?: ReactNode;
}) {
  const kettePortiert = inhalt.uebersicht.kette.filter((k) => k.uebung !== undefined);
  const ketteIndex = kettePortiert.findIndex((k) => k.uebung === uebung.id);
  const zurueck = ketteIndex > 0 ? kettePortiert[ketteIndex - 1] : undefined;
  const vor = ketteIndex !== -1 && ketteIndex < kettePortiert.length - 1 ? kettePortiert[ketteIndex + 1] : undefined;

  return (
    <div className="kopf">
      <div className="kopf-titel">
        <div className="typ">
          <a className="kurs-zurueck" href="#/">
            {t('zurueck-zum-kurs')}
          </a>
          <span className="typ-text">{uebung.typzeile}</span>
          {(zurueck || vor) && (
            <span className="typ-nav">
              {zurueck ? (
                <a
                  href={`#/${zurueck.uebung}`}
                  aria-label={tf('kette-vorherige', { titel: ohneHtml(zurueck.titel) })}
                  onClick={(ev) => ohneNeuenTab(ev, () => navigiereZuUebung(zurueck.uebung!))}
                >
                  <span aria-hidden="true">←</span>
                </a>
              ) : (
                <button type="button" disabled aria-label={t('kette-keine-vorherige')}>
                  <span aria-hidden="true">←</span>
                </button>
              )}
              {vor && (
                <a
                  href={`#/${vor.uebung}`}
                  aria-label={tf('kette-naechste', { titel: ohneHtml(vor.titel) })}
                  onClick={(ev) => ohneNeuenTab(ev, () => navigiereZuUebung(vor.uebung!))}
                >
                  <span aria-hidden="true">→</span>
                </a>
              )}
            </span>
          )}
        </div>
        <h1>{uebung.titel}</h1>
        <p className="unter">
          <MarkdownZeile text={uebung.untertitel} />
        </p>
      </div>
      <div className="direkt">
        <div className="direkt-oben">
          {buch && aufBuch && (
            <div className="reihe">
              <button type="button" className="knopf" onClick={aufBuch} aria-label={tf('buch-oeffnen-aria', { titel: buch.knopf })}>
                {buch.emoji && <span className="em" aria-hidden="true">{buch.emoji}</span>}
                {buch.knopf}
              </button>
            </div>
          )}
          <div className="kopf-werkzeuge">
            <button
              type="button"
              className="hilfe-knopf"
              onClick={() => schalteHilfe()}
              title={t('hilfe-oeffnen')}
              aria-label={t('hilfe-oeffnen')}
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </button>
            {werkzeuge().map(({ id, Knopf }) => (Knopf ? <Knopf key={id} /> : null))}
            {aufEinstellungen && (
              <button
                type="button"
                className="einstellungen-knopf"
                onClick={aufEinstellungen}
                title={t('einstellungen-titel')}
                aria-label={t('einstellungen-titel')}
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </button>
            )}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
