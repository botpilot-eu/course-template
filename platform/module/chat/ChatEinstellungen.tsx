/*
 * Abschnitt im Einstellungsdialog: Kurs-Kennwort oder eigener API-Schlüssel
 * und API-Adresse für den Chat. Der gespeicherte Schlüssel wird nicht
 * im Klartext angezeigt und ist unkopierbar.
 */
import { useEffect, useRef, useState } from 'react';
import { t } from '@platform/texte';
import { holeZugangsdaten } from './auth';
import { ladeModelle, MODELL_FALLBACK, waehleChatModell } from './client';
import {
  beiChatWechsel,
  istKeyGesetzt,
  ladeKey,
  ladeModell,
  ladeUrl,
  loescheZugangsdaten,
  setzeKey,
  setzeModell,
  setzeUrl,
  speichereZugangsdaten,
} from './einstellungen';
import { ChatFehler } from './typen';

export function ChatEinstellungen() {
  const [keyDa, setKeyDa] = useState(istKeyGesetzt);
  const [url, setUrl] = useState(ladeUrl);
  const [kennwort, setKennwort] = useState('');
  const [authLaeuft, setAuthLaeuft] = useState(false);
  const [meldung, setMeldung] = useState<{ text: string; typ: 'erfolg' | 'fehler' } | null>(null);
  const [modelle, setModelle] = useState<string[]>([]);
  const [modell, setModell] = useState(ladeModell);
  const [laedtModelle, setLaedtModelle] = useState(false);
  const modellAbruch = useRef<AbortController | null>(null);
  /* Nach Kurskennwort oder Test-Knopf: Luna wählen, auch wenn ein anderes
   * Modell gespeichert ist. Die automatische Liste (URL-Tipperei) lässt
   * eine bewusste Auswahl stehen, solange sie noch in der Liste ist. */
  const lunaVorrang = useRef(false);

  useEffect(() => {
    return beiChatWechsel(() => {
      setKeyDa(istKeyGesetzt());
      setUrl(ladeUrl());
      setModell(ladeModell());
    });
  }, []);

  /* Trägt eine geladene Liste ein. Mit lunaVorrang (Kennwort, Test-Knopf)
   * wird Luna genommen, sobald sie in der Liste steht; sonst bleibt das
   * gespeicherte Modell, falls es noch vorkommt. */
  const wendeModelle = (liste: string[]) => {
    setModelle(liste);
    const gespeichert = ladeModell();
    const vorrang = lunaVorrang.current;
    lunaVorrang.current = false;
    const wahl = vorrang
      ? waehleChatModell(liste)
      : liste.includes(gespeichert)
        ? gespeichert
        : waehleChatModell(liste, gespeichert);
    setModell(wahl);
    setzeModell(wahl);
  };

  /* Modellliste laden — entprellt aus dem Effekt (URL tippt Tastenweise),
   * sofort über den Test-Knopf. Fehlschlag oder leere Liste: Auswahl
   * verstecken, gespeichertes bzw. Luna-Fallback behalten. */
  const ladeModellliste = () => {
    if (!istKeyGesetzt()) {
      setModelle([]);
      setLaedtModelle(false);
      return;
    }
    modellAbruch.current?.abort();
    const controller = new AbortController();
    modellAbruch.current = controller;
    setLaedtModelle(true);
    ladeModelle(ladeKey(), ladeUrl() || url, controller.signal)
      .then((liste) => {
        if (controller.signal.aborted) return;
        if (!liste.length) {
          setModelle([]);
          if (lunaVorrang.current || !ladeModell()) setzeModell(MODELL_FALLBACK);
          setModell(ladeModell() || MODELL_FALLBACK);
          lunaVorrang.current = false;
          return;
        }
        wendeModelle(liste);
      })
      .catch((grund) => {
        if (grund instanceof DOMException && grund.name === 'AbortError') return;
        setModelle([]);
        if (lunaVorrang.current || !ladeModell()) setzeModell(MODELL_FALLBACK);
        setModell(ladeModell() || MODELL_FALLBACK);
        lunaVorrang.current = false;
      })
      .finally(() => {
        if (!controller.signal.aborted) setLaedtModelle(false);
      });
  };

  useEffect(() => {
    if (!keyDa) {
      setModelle([]);
      setLaedtModelle(false);
      return;
    }
    setLaedtModelle(true);
    const timer = setTimeout(ladeModellliste, 500);
    return () => {
      clearTimeout(timer);
      modellAbruch.current?.abort();
    };
  }, [keyDa, url]);

  const kursSchluesselLaden = async () => {
    const kw = kennwort.trim();
    if (!kw || authLaeuft) return;
    setAuthLaeuft(true);
    setMeldung(null);
    try {
      const daten = await holeZugangsdaten(kw);
      lunaVorrang.current = true;
      speichereZugangsdaten({
        ...daten,
        model: daten.model && /luna/i.test(daten.model) ? daten.model : MODELL_FALLBACK,
      });
      setKennwort('');
      setUrl(daten.url);
      setMeldung({ text: t('einstellungen-chat-key-gesetzt'), typ: 'erfolg' });
      ladeModellliste();
    } catch (err) {
      const msg = err instanceof ChatFehler ? err.message : t('chat-kennwort-ungueltig');
      setMeldung({ text: msg, typ: 'fehler' });
    } finally {
      setAuthLaeuft(false);
    }
  };

  const zugangEntfernen = () => {
    loescheZugangsdaten();
    setKennwort('');
    setUrl('');
    setModell('');
    setMeldung(null);
  };

  /* Test-Knopf: lädt die Modellliste sofort neu (auch als Wiederholung,
   * wenn das Laden fehlgeschlagen ist und die Auswahl versteckt ist). */
  const modellTestKnopf = (
    <button
      type="button"
      className="knopf leise"
      onClick={() => {
        lunaVorrang.current = true;
        ladeModellliste();
      }}
      disabled={laedtModelle}
      title={t('einstellungen-chat-modell-test')}
      aria-label={t('einstellungen-chat-modell-test')}
    >
      {t('einstellungen-chat-modell-test')}
    </button>
  );

  return (
    <div className="einstellungen-abschnitt">
      <h4>{t('einstellungen-chat-titel')}</h4>
      <p className="einstellungen-intro">{t('einstellungen-chat-intro')}</p>

      <label className="chat-feld">
        <span>{t('einstellungen-chat-kennwort')}</span>
        <div className="chat-auth-zeile">
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder={t('chat-kennwort-platzhalter')}
            value={kennwort}
            onChange={(e) => setKennwort(e.target.value)}
            disabled={authLaeuft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                kursSchluesselLaden();
              }
            }}
          />
          <button
            type="button"
            className="knopf"
            disabled={authLaeuft || !kennwort.trim()}
            onClick={kursSchluesselLaden}
            aria-label={t('einstellungen-chat-abrufen')}
          >
            {authLaeuft ? '…' : t('einstellungen-chat-abrufen')}
          </button>
        </div>
        {meldung && (
          <p className={meldung.typ === 'erfolg' ? 'chat-erfolg' : 'chat-fehler'} aria-live="polite">
            {meldung.text}
          </p>
        )}
      </label>

      <label className="chat-feld">
        <span>{t('einstellungen-chat-key')}</span>
        {keyDa ? (
          <div className="chat-key-zeile">
            <input
              type="password"
              readOnly
              value="••••••••••••••••"
              aria-label={t('einstellungen-chat-key-gesetzt')}
              onCopy={(e) => e.preventDefault()}
              onCut={(e) => e.preventDefault()}
              onContextMenu={(e) => e.preventDefault()}
              style={{ userSelect: 'none' }}
            />
            <button
              type="button"
              className="knopf leise"
              onClick={zugangEntfernen}
              aria-label={t('einstellungen-chat-loeschen')}
            >
              {t('einstellungen-chat-loeschen')}
            </button>
          </div>
        ) : (
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-..."
            onChange={(e) => {
              setzeKey(e.target.value);
            }}
          />
        )}
      </label>

      <label className="chat-feld">
        <span>{t('einstellungen-chat-url')}</span>
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('einstellungen-chat-url-platzhalter')}
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setzeUrl(e.target.value);
          }}
        />
      </label>

      {keyDa && (
        <div className="chat-feld">
          {modelle.length > 0 ? (
            <>
              <span>{t('einstellungen-chat-modell')}</span>
              <div className="chat-key-zeile">
                <select
                  value={modell}
                  onChange={(e) => {
                    setModell(e.target.value);
                    setzeModell(e.target.value);
                  }}
                  aria-label={t('einstellungen-chat-modell')}
                >
                  {modelle.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                {modellTestKnopf}
              </div>
            </>
          ) : (
            <>
              {laedtModelle && <p className="chat-ladehinweis">{t('einstellungen-chat-modell-laden')}</p>}
              <div className="chat-key-zeile">{modellTestKnopf}</div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
