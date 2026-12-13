/*
 * Chat-Overlay — schwebendes Fenster für Rückfragen an ein Sprachmodell.
 * Lebt in App.tsx (nicht in UebungsSeite), damit Stationswechsel den
 * Verlauf nicht zurücksetzen; ein Schließen des Fensters (Knopf im Kopf)
 * unmountet es dagegen und verwirft den Verlauf bewusst — "nur im Speicher"
 * heißt hier: an die Lebensdauer der Komponente gebunden, nicht an Reload.
 * Wenn noch kein Schlüssel vorliegt, wird nach dem Kurskennwort gefragt.
 */
import { useEffect, useRef, useState } from 'react';
import { sinnvollesZiel } from '@platform/kern/ziel';
import { leseTabKrume } from '@platform/kern/krume';
import { GlossarAktiv } from '@platform/bloecke/GlossarMarke';
import { Markdown } from '@platform/bloecke/Markdown';
import { useZiehFenster } from '@platform/rahmen/useZiehFenster';
import { t, tf } from '@platform/texte';
import { holeZugangsdaten } from './auth';
import { MODELL_FALLBACK, stromeAntwort } from './client';
import {
  beiChatWechsel,
  istKeyGesetzt,
  ladeKey,
  ladeModell,
  ladeUrl,
  loescheZugangsdaten,
  schalteChat,
  setzeModell,
  speichereZugangsdaten,
} from './einstellungen';
import { baueSystemprompt, holeSelektionsText } from './kontext';
import { ChatFehler, type Nachricht, type Rolle } from './typen';
import { alsMarkdown } from './verlauf';

const FENSTER_BREITE = 380;
const FENSTER_HOEHE_SCHAETZUNG = 420;
const EINGABE_MAX = 2000;

const NACHRICHT_KLASSE: Record<Rolle, string> = {
  system: 'chat-system',
  user: 'chat-nutzer',
  assistant: 'chat-assistent',
};

export function ChatFenster() {
  const { fensterRef, pos, startZiehen } = useZiehFenster('unten-rechts', FENSTER_BREITE, FENSTER_HOEHE_SCHAETZUNG);
  const [hatKey, setHatKey] = useState(istKeyGesetzt);
  const [kennwort, setKennwort] = useState('');
  const [authLaeuft, setAuthLaeuft] = useState(false);
  const [authFehler, setAuthFehler] = useState<string | null>(null);

  const [verlauf, setVerlauf] = useState<Nachricht[]>([]);
  const [eingabe, setEingabe] = useState('');
  const [streamText, setStreamText] = useState('');
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [ziel, setZiel] = useState<Element | null>(null);
  const abbruch = useRef<AbortController | null>(null);
  const verlaufEndeRef = useRef<HTMLDivElement>(null);

  useEffect(() => beiChatWechsel(() => setHatKey(istKeyGesetzt())), []);

  useEffect(() => {
    const klick = (e: MouseEvent) => {
      const node = e.target;
      if (!(node instanceof Element)) return;
      if (node.closest('.chat-fenster') || node.closest('.einstellungen-overlay')) return;
      setZiel(sinnvollesZiel(node));
    };
    document.addEventListener('click', klick, true);
    return () => document.removeEventListener('click', klick, true);
  }, []);

  useEffect(() => {
    const pruefe = () => {
      setZiel((z) => (z && z.isConnected ? z : null));
    };
    window.addEventListener('hashchange', pruefe);
    return () => window.removeEventListener('hashchange', pruefe);
  }, []);

  /* Ein laufender Strom darf keine Antwort mehr ins State schreiben, sobald
   * das Fenster geschlossen (also unmountet) wird. */
  useEffect(() => {
    return () => {
      abbruch.current?.abort();
    };
  }, []);

  useEffect(() => {
    verlaufEndeRef.current?.scrollIntoView?.({ block: 'end' });
  }, [verlauf, streamText]);

  const selektionsText = holeSelektionsText(ziel);

  const authAbsenden = async (e: React.FormEvent) => {
    e.preventDefault();
    const kw = kennwort.trim();
    if (!kw || authLaeuft) return;
    setAuthLaeuft(true);
    setAuthFehler(null);
    try {
      const daten = await holeZugangsdaten(kw);
      speichereZugangsdaten({
        ...daten,
        model: daten.model && /luna/i.test(daten.model) ? daten.model : MODELL_FALLBACK,
      });
      if (!ladeModell()) setzeModell(MODELL_FALLBACK);
      setKennwort('');
      setAuthFehler(null);
      setHatKey(true);
    } catch (err) {
      const msg = err instanceof ChatFehler ? err.message : t('chat-kennwort-ungueltig');
      setAuthFehler(msg);
    } finally {
      setAuthLaeuft(false);
    }
  };

  /* text: für den „Erklären"-Knopf, der einen festen Text absendet, ohne
   * das Eingabefeld anzufassen. neu: verwirft den bisherigen Verlauf, statt
   * daran anzuhängen (ebenfalls für „Erklären" — die Erklärung soll sich nur
   * auf das gerade angeklickte Element beziehen, nicht auf ein laufendes
   * Gespräch). basisVerlauf löst das inline statt über ein vorgeschaltetes
   * neuerChat(): ein separater Aufruf würde hier noch den alten
   * verlauf-Wert aus dem State-Closure sehen, weil setState asynchron ist. */
  const senden = async (optionen?: { text?: string; neu?: boolean }) => {
    const text = optionen?.text ?? eingabe.trim();
    if (!text || laedt) return;
    if (optionen?.text === undefined) setEingabe('');
    setFehler(null);
    if (optionen?.neu) abbruch.current?.abort();

    const nutzerNachricht: Nachricht = { rolle: 'user', inhalt: text };
    const basisVerlauf = optionen?.neu ? [] : verlauf;
    const naechsterVerlauf = [...basisVerlauf, nutzerNachricht];
    setVerlauf(naechsterVerlauf);
    setLaedt(true);
    setStreamText('');

    const controller = new AbortController();
    abbruch.current = controller;
    /* Systemprompt wird bei jedem Absenden neu gebaut, damit er die
     * aktuelle Krume und das zuletzt angeklicktes Element trägt. */
    const anfrage: Nachricht[] = [{ rolle: 'system', inhalt: baueSystemprompt(ziel) }, ...naechsterVerlauf];

    let ergebnis = '';
    try {
      for await (const stueck of stromeAntwort(anfrage, ladeKey(), ladeUrl(), controller.signal)) {
        ergebnis += stueck;
        setStreamText(ergebnis);
      }
      if (ergebnis) {
        setVerlauf((v) => [...v, { rolle: 'assistant', inhalt: ergebnis }]);
      }
    } catch (fehlerObj) {
      if (fehlerObj instanceof ChatFehler) {
        if (fehlerObj.status === 401 || fehlerObj.status === 403) {
          loescheZugangsdaten();
          setHatKey(false);
          setAuthFehler(t('chat-key-abgelaufen'));
          return;
        }
        setFehler(fehlerObj.message);
      } else {
        setFehler(t('chat-fehler-unbekannt'));
      }
    } finally {
      setStreamText('');
      setLaedt(false);
      abbruch.current = null;
    }
  };

  const neuerChat = () => {
    abbruch.current?.abort();
    abbruch.current = null;
    setVerlauf([]);
    setStreamText('');
    setFehler(null);
    setLaedt(false);
  };

  const exportieren = () => {
    const markdown = alsMarkdown(verlauf, leseTabKrume());
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chat-${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      ref={fensterRef}
      className="chat-fenster"
      role="region"
      aria-label={t('chat-titel')}
      style={{ left: pos.left, top: pos.top, right: 'auto' }}
    >
      <div className="chat-griff" onPointerDown={startZiehen}>
        <h3>{t('chat-titel')}</h3>
        <div className="chat-werkzeuge" onPointerDown={(e) => e.stopPropagation()}>
          {hatKey && (
            <>
              <button
                type="button"
                className="knopf leise"
                onClick={neuerChat}
                disabled={verlauf.length === 0 && !laedt}
                aria-label={t('chat-neu')}
              >
                {t('chat-neu')}
              </button>
              <button
                type="button"
                className="knopf leise"
                onClick={exportieren}
                disabled={verlauf.length === 0}
                aria-label={t('chat-export')}
              >
                {t('chat-export')}
              </button>
            </>
          )}
          <button type="button" className="chat-schliessen" onClick={() => schalteChat(false)} aria-label={t('schliessen')}>
            ✕
          </button>
        </div>
      </div>

      {!hatKey ? (
        <div className="chat-kurs-auth">
          <p className="chat-kurs-hinweis">
            {authFehler ? authFehler : t('chat-kennwort-aufforderung')}
          </p>
          <form onSubmit={authAbsenden} className="chat-kurs-form">
            <input
              type="text"
              value={kennwort}
              onChange={(e) => setKennwort(e.target.value)}
              placeholder={t('chat-kennwort-platzhalter')}
              disabled={authLaeuft}
              autoFocus
              aria-label={t('chat-kennwort-aufforderung')}
              autoComplete="off"
              spellCheck={false}
            />
            <div className="chat-aktionen">
              <button
                type="submit"
                className="knopf stark"
                disabled={authLaeuft || !kennwort.trim()}
                aria-label={t('chat-kennwort-senden')}
              >
                {authLaeuft ? t('chat-kennwort-pruefen') : t('chat-kennwort-senden')}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <>
          <div className="chat-verlauf">
            {verlauf.length === 0 && !laedt && <p className="chat-leer">{t('chat-leer')}</p>}
            {verlauf.map((nachricht, i) => (
              <div key={i} className={`chat-nachricht ${NACHRICHT_KLASSE[nachricht.rolle]}`}>
                {nachricht.rolle === 'assistant' ? (
                  <GlossarAktiv.Provider value={false}>
                    <Markdown text={nachricht.inhalt} />
                  </GlossarAktiv.Provider>
                ) : (
                  nachricht.inhalt
                )}
              </div>
            ))}
            {laedt && (
              <div className="chat-nachricht chat-assistent" aria-live="polite">
                {streamText ? (
                  <GlossarAktiv.Provider value={false}>
                    <Markdown text={streamText} />
                  </GlossarAktiv.Provider>
                ) : (
                  t('chat-denkt')
                )}
              </div>
            )}
            <div ref={verlaufEndeRef} />
          </div>

          {fehler && (
            <p className="chat-fehler" aria-live="polite">
              {tf('chat-fehler', { meldung: fehler })}
            </p>
          )}

          {selektionsText && (
            <div className="chat-selektion">
              <span className="chat-selektion-text">{selektionsText}</span>
              <button
                type="button"
                className="chat-selektion-loeschen"
                onClick={() => setZiel(null)}
                aria-label={t('chat-selektion-loeschen')}
              >
                {t('chat-selektion-loeschen')}
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              senden();
            }}
          >
            <textarea
              value={eingabe}
              onChange={(e) => setEingabe(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  senden();
                }
              }}
              placeholder={t('chat-platzhalter')}
              rows={2}
              maxLength={EINGABE_MAX}
              aria-label={t('chat-platzhalter')}
            />
            <div className="chat-aktionen">
              <button
                type="button"
                className="knopf leise"
                onClick={() => senden({ text: t('chat-was-tun-nachricht'), neu: true })}
                disabled={laedt}
                aria-label={t('chat-was-tun')}
              >
                {t('chat-was-tun')}
              </button>
              <button
                type="button"
                className="knopf leise"
                onClick={() => senden({ text: t('chat-erklaeren-nachricht'), neu: true })}
                disabled={laedt}
                aria-label={t('chat-erklaeren')}
              >
                {t('chat-erklaeren')}
              </button>
              <button
                type="submit"
                className="knopf stark"
                disabled={laedt || eingabe.trim() === ''}
                aria-label={t('chat-senden')}
              >
                {t('chat-senden')}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
