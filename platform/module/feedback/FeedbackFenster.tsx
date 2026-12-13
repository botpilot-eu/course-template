/*
 * Frei schwebendes Feedback-Fenster. Lebt in App.tsx (nicht in UebungsSeite),
 * damit Stationswechsel den Text und die Position nicht zurücksetzen.
 * Ziehen nur an der Kopfleiste; Absenden schreibt spur.record('feedback').
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  beiFeedbackListeWechsel,
  beiPinEditorOeffnen,
  exportiereFeedbackAlsYaml,
  FEEDBACK_TEXT_MAX,
  findeElementFuerFeedback,
  findeFeedbackFuerZiel,
  holeAktiveFeedbacks,
  loescheFeedbackEintrag,
  setzFeedbackAn,
  speichereFeedbackEintrag,
  toggleAkzeptiert,
  type FeedbackEintrag,
} from './feedback';
import {
  SPRACHE,
  spracheKurz,
  spracheName,
  beiSprachwechsel,
  istMehrsprachigesPaket,
  verfuegbareSprachen,
  wechsleSprache,
} from '@platform/sprache';
import { beschreibeZiel, kappeText, sinnvollesZiel } from '@platform/kern/ziel';
import { leseTabKrume } from '@platform/kern/krume';
import { t, tf } from '@platform/texte';
import { holeSpur } from '@modul/spur/instanz';
import { useZiehFenster } from '@platform/rahmen/useZiehFenster';

const FENSTER_BREITE = 300;
const FENSTER_HOEHE_SCHAETZUNG = 320;

export function FeedbackFenster() {
  const { fensterRef, pos, startZiehen } = useZiehFenster('oben-rechts', FENSTER_BREITE, FENSTER_HOEHE_SCHAETZUNG);
  const [text, setText] = useState('');
  const [ziel, setZiel] = useState<Element | null>(null);
  const [krume, setKrume] = useState(leseTabKrume);
  const [gesendet, setGesendet] = useState(false);
  const gesendetTimer = useRef<ReturnType<typeof setTimeout>>();
  const [sprache, setSprache] = useState(SPRACHE);
  const [feedbacks, setFeedbacks] = useState<FeedbackEintrag[]>(holeAktiveFeedbacks);

  useEffect(() => beiSprachwechsel(setSprache), []);

  useEffect(() => {
    setFeedbacks(holeAktiveFeedbacks());
    return beiFeedbackListeWechsel(() => {
      setFeedbacks(holeAktiveFeedbacks());
    });
  }, []);

  useEffect(() => {
    return beiPinEditorOeffnen((zielNode, eintrag) => {
      const el = sinnvollMitKlasse(zielNode);
      setZiel(el);
      const existing = eintrag || (el ? findeFeedbackFuerZiel(el) : undefined);
      setText(existing?.text ?? '');
      requestAnimationFrame(() => setKrume(leseTabKrume()));
    });
  }, []);

  useEffect(() => {
    /* Klicks im Chat-Fenster oder Feedback-Pin dürfen nicht als neues Feedback-Ziel markiert werden */
    const klick = (e: MouseEvent) => {
      const node = e.target;
      if (!(node instanceof Element)) return;
      if (
        node.closest('.feedback-fenster') ||
        node.closest('.einstellungen-overlay') ||
        node.closest('.chat-fenster') ||
        node.closest('.feedback-pin')
      )
        return;
      const el = sinnvollMitKlasse(node);
      setZiel(el);
      const existing = findeFeedbackFuerZiel(el);
      setText(existing?.text ?? '');
      requestAnimationFrame(() => setKrume(leseTabKrume()));
    };
    document.addEventListener('click', klick, true);
    return () => document.removeEventListener('click', klick, true);
  }, []);

  useEffect(() => {
    return () => {
      document.querySelectorAll('.feedback-ziel').forEach((n) => n.classList.remove('feedback-ziel'));
      if (gesendetTimer.current !== undefined) clearTimeout(gesendetTimer.current);
    };
  }, []);

  useLayoutEffect(() => {
    setKrume(leseTabKrume());
  }, []);

  /* Stationswechsel remountet UebungsSeite, nicht dieses Fenster — ein
   * abgemeldetes Ziel darf nicht als Label stehen bleiben. */
  useEffect(() => {
    const pruefe = () => {
      setZiel((z) => (z && z.isConnected ? z : null));
      setKrume(leseTabKrume());
    };
    window.addEventListener('hashchange', pruefe);
    return () => window.removeEventListener('hashchange', pruefe);
  }, []);

  const senden = () => {
    const notiz = kappeText(text, FEEDBACK_TEXT_MAX);
    if (!notiz) return;
    const data: {
      text: string;
      hash?: string;
      crumb?: string;
      target?: string;
      mark?: string;
      label?: string;
      akzeptiert?: string;
    } = {
      text: notiz,
      hash: window.location.hash,
    };
    const ort = leseTabKrume();
    if (ort) data.crumb = ort;
    const lebendig = ziel !== null && ziel.isConnected ? ziel : null;
    if (lebendig) {
      const beschreibung = beschreibeZiel(lebendig);
      data.target = beschreibung.target;
      data.label = beschreibung.label;
      if (beschreibung.mark !== undefined) data.mark = beschreibung.mark;
    }
    speichereFeedbackEintrag(data);
    holeSpur()?.record('feedback', data);
    setText('');
    setGesendet(true);
    if (gesendetTimer.current !== undefined) clearTimeout(gesendetTimer.current);
    gesendetTimer.current = setTimeout(() => {
      setGesendet(false);
      gesendetTimer.current = undefined;
    }, 2000);
  };

  const loeschen = () => {
    const lebendig = ziel !== null && ziel.isConnected ? ziel : null;
    if (lebendig) {
      const beschreibung = beschreibeZiel(lebendig);
      loescheFeedbackEintrag(lebendig);
      holeSpur()?.record('feedback', {
        text: '',
        status: 'cleared',
        cleared: 'ja',
        hash: window.location.hash,
        target: beschreibung.target,
        label: beschreibung.label,
        ...(beschreibung.mark ? { mark: beschreibung.mark } : {}),
      });
    }
    setText('');
  };

  const geheZuFeedback = (richtung: 'vorheriges' | 'naechstes') => {
    const liste = holeAktiveFeedbacks();
    if (liste.length === 0) return;

    let idx = -1;
    if (ziel) {
      const aktuell = findeFeedbackFuerZiel(ziel);
      if (aktuell) {
        idx = liste.findIndex((f) => f.id === aktuell.id);
      }
    }

    let neuerIndex: number;
    if (idx === -1) {
      neuerIndex = richtung === 'naechstes' ? 0 : liste.length - 1;
    } else {
      neuerIndex = richtung === 'naechstes' ? (idx + 1) % liste.length : (idx - 1 + liste.length) % liste.length;
    }

    const zielEintrag = liste[neuerIndex];
    setText(zielEintrag.text);

    if (zielEintrag.hash && window.location.hash !== zielEintrag.hash) {
      window.location.hash = zielEintrag.hash;
    }

    const hebeHervor = () => {
      const el = findeElementFuerFeedback(zielEintrag);
      if (el) {
        const me = sinnvollMitKlasse(el);
        setZiel(me);
        setKrume(leseTabKrume());
        if (typeof me.scrollIntoView === 'function') {
          me.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    };

    hebeHervor();
    requestAnimationFrame(() => {
      setTimeout(hebeHervor, 80);
    });
  };

  const zielInfo = ziel !== null && ziel.isConnected ? beschreibeZiel(ziel) : null;
  const meingefuegtesEintrag = ziel !== null && ziel.isConnected ? findeFeedbackFuerZiel(ziel) : undefined;
  const hatAktivesFeedback = meingefuegtesEintrag !== undefined;

  const toggleAkzeptieren = () => {
    const lebendig = ziel !== null && ziel.isConnected ? ziel : null;
    if (lebendig) {
      const neuState = toggleAkzeptiert(lebendig);
      const me = meingefuegtesEintrag || findeFeedbackFuerZiel(lebendig);
      if (me) {
        holeSpur()?.record('feedback', {
          text: me.text,
          hash: me.hash || window.location.hash,
          target: me.target || '',
          label: me.label || '',
          ...(me.mark ? { mark: me.mark } : {}),
          akzeptiert: neuState ? 'ja' : 'nein',
        });
      }
    }
  };

  return (
    <div
      ref={fensterRef}
      className="feedback-fenster"
      role="region"
      aria-label={t('feedback-titel')}
      style={{ left: pos.left, top: pos.top, right: 'auto' }}
    >
      <div className="feedback-griff" onPointerDown={startZiehen}>
        <div className="feedback-titel-gruppe">
          <h3>{t('feedback-titel')}</h3>
          <button
            type="button"
            className="feedback-yaml-link"
            disabled={feedbacks.length === 0}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => void exportiereFeedbackAlsYaml()}
            aria-label={t('feedback-exportieren')}
            title={t('feedback-exportieren')}
          >
            {t('feedback-exportieren')}
          </button>
        </div>
        <div className="feedback-werkzeuge" onPointerDown={(e) => e.stopPropagation()}>
          {istMehrsprachigesPaket() && (
            <div className="feedback-sprachen">
              {verfuegbareSprachen().map((id) => (
                <button
                  type="button"
                  key={id}
                  data-an={sprache === id ? 'ja' : 'nein'}
                  aria-pressed={sprache === id}
                  aria-label={spracheName(id)}
                  title={spracheName(id)}
                  onClick={() => wechsleSprache(id, false)}
                >
                  {spracheKurz(id)}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="feedback-schliessen"
            onClick={() => {
              document.querySelectorAll('.feedback-ziel').forEach((n) => n.classList.remove('feedback-ziel'));
              setzFeedbackAn(false);
            }}
            aria-label={t('schliessen')}
            title={t('schliessen')}
          >
            ✕
          </button>
        </div>
      </div>
      {krume !== '' && <p className="feedback-krume">{krume}</p>}
      <p className="feedback-zielzeile">{zielInfo ? tf('feedback-ziel', { label: zielInfo.label }) : t('feedback-ziel-leer')}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          senden();
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              senden();
            }
          }}
          placeholder={t('feedback-platzhalter')}
          rows={4}
          maxLength={FEEDBACK_TEXT_MAX}
          aria-label={t('feedback-platzhalter')}
        />
        <div className="feedback-aktionen">
          <div className="feedback-nav">
            <button
              type="button"
              className="knopf leise"
              disabled={feedbacks.length <= 1}
              onClick={() => geheZuFeedback('vorheriges')}
              aria-label={t('feedback-vorheriges')}
              title={t('feedback-vorheriges')}
            >
              ‹
            </button>
            <button
              type="button"
              className="knopf leise"
              disabled={feedbacks.length <= 1}
              onClick={() => geheZuFeedback('naechstes')}
              aria-label={t('feedback-naechstes')}
              title={t('feedback-naechstes')}
            >
              ›
            </button>
          </div>
          <span className="feedback-status" aria-live="polite">
            {gesendet ? t('feedback-gesendet') : ''}
          </span>
          {hatAktivesFeedback && (
            <>
              <button
                type="button"
                className={`knopf leise feedback-akzeptieren-knopf ${meingefuegtesEintrag?.akzeptiert ? 'aktiv' : ''}`}
                onClick={toggleAkzeptieren}
                aria-pressed={Boolean(meingefuegtesEintrag?.akzeptiert)}
                aria-label={t('feedback-akzeptieren')}
                title={t('feedback-akzeptieren')}
              >
                ✓
              </button>
              <button type="button" className="knopf leise" onClick={loeschen} aria-label={t('feedback-loeschen')}>
                {t('feedback-loeschen')}
              </button>
            </>
          )}
          <button
            type="submit"
            className="knopf stark"
            disabled={kappeText(text, FEEDBACK_TEXT_MAX) === ''}
            aria-label={t('feedback-senden')}
          >
            {t('feedback-senden')}
          </button>
        </div>
      </form>
    </div>
  );
}

function sinnvollMitKlasse(node: Element): Element {
  const sinnvoll = sinnvollesZiel(node);
  document.querySelectorAll('.feedback-ziel').forEach((n) => n.classList.remove('feedback-ziel'));
  sinnvoll.classList.add('feedback-ziel');
  return sinnvoll;
}

