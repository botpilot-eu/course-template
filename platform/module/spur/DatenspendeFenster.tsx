/*
 * Das Datenspende-Verwaltungsfenster — vorher SpurEinstellungen.tsx, ein
 * Abschnitt tief im Einstellungsdialog. Nicht modal: freischwebende Tafel
 * (Muster des Feedback-Fensters), die Übung bleibt daneben bedienbar; Ziehen
 * nur an der Kopfleiste (useZiehFenster), Escape und ✕ schließen. Die
 * Sitzungsverwaltung (Anlegen/Wechseln/Löschen/Herunterladen/Importieren)
 * ist unverändert aus SpurEinstellungen.tsx übernommen, nur der Ort ist
 * neu. Neu: Senden (upload.ts), Umbenennen (Session.name), Ansehen
 * (DatenspendeListe).
 *
 * Ohne gesetzte spur-Instanz rendert dieses Fenster nichts — eine Übung
 * ohne Aufzeichnung soll keinen leeren Kasten zeigen (siehe instanz.ts).
 */
import { useEffect, useRef, useState } from 'react';
import { load } from 'js-yaml';
import { konfig } from '@platform/konfig';
import { t, tf, zahl } from '@platform/texte';
import { useZiehFenster } from '@platform/rahmen/useZiehFenster';
import type { Session, Summary } from './types';
import { holeSpur } from './instanz';
import { meldeSitzungsdatenWechsel } from './ereignisse';
import { dateiName, generiereSitzungsName, holeSlug, wechsleSlug } from './slug';
import { ladeVerfolgungAn, schalteVerfolgung } from './verfolgung';
import { sendeSpur } from './upload';
import { DatenspendeListe } from './DatenspendeListe';

type LoeschStatus = 'bereit' | 'laeuft' | 'fertig';
type ImportStatus = 'bereit' | 'laeuft' | 'erfolg' | 'fehler';
type SendenStatus = 'bereit' | 'laeuft' | 'erfolg' | 'fehler';

export function DatenspendeFenster({ zu }: { zu: () => void }) {
  const { fensterRef, pos, startZiehen } = useZiehFenster('oben-rechts', 500, 600);
  const spur = holeSpur();
  const [verfolgungAn, setVerfolgungAn] = useState(() => spur?.status().active ?? ladeVerfolgungAn());
  const [slug, setSlug] = useState(holeSlug);
  const [sitzungen, setSitzungen] = useState<Session[]>([]);
  const [zusammenfassung, setZusammenfassung] = useState<Summary | null>(null);
  const [herunterladenLaeuft, setHerunterladenLaeuft] = useState(false);
  const [sendenStatus, setSendenStatus] = useState<SendenStatus>('bereit');
  const [loeschStatus, setLoeschStatus] = useState<LoeschStatus>('bereit');
  const [importStatus, setImportStatus] = useState<ImportStatus>('bereit');
  const [umbenennenId, setUmbenennenId] = useState<string | null>(null);
  const [umbenennenWert, setUmbenennenWert] = useState('');
  const [aktualisierung, setAktualisierung] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const ladeDaten = async () => {
    if (!spur) return;
    const activeS = spur.status().session;
    const list = await spur.sessions();
    setSitzungen(list);
    setZusammenfassung(await spur.summary({ session: activeS }));
    /* Wer an den Ereignissen dieser Sitzung hängt — heute feedback mit
     * seinen Pins —, liest jetzt nach. */
    meldeSitzungsdatenWechsel();
  };

  useEffect(() => {
    let lebendig = true;
    ladeDaten().then(() => {
      if (!lebendig) return;
    });
    return () => {
      lebendig = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Frisch aufgezeichnete Ereignisse sollen sichtbar werden, ohne dass man
   * das Fenster schließt und wieder öffnet: status() ist billig — erst wenn
   * der Zähler wächst, werden Zusammenfassung und Liste wirklich nachgelesen. */
  useEffect(() => {
    if (!spur) return;
    let bekannt = spur.status().recorded;
    const uhr = window.setInterval(() => {
      const jetzt = spur.status().recorded;
      if (jetzt !== bekannt) {
        bekannt = jetzt;
        void ladeDaten();
        setAktualisierung((a) => a + 1);
      }
    }, 2000);
    return () => window.clearInterval(uhr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spur]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') zu();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [zu]);

  if (!spur) return null;

  const aktiveSitzungId = spur.status().session;
  const aktiveSitzung = sitzungen.find((s) => s.id === aktiveSitzungId) ?? { id: aktiveSitzungId };
  const ziel = konfig().datenspende;

  const umschalten = (an: boolean) => {
    schalteVerfolgung(spur, an);
    setVerfolgungAn(an);
  };

  const herunterladen = async () => {
    setHerunterladenLaeuft(true);
    try {
      const daten = await spur.buildExport({ session: aktiveSitzungId });
      const blob = new Blob([JSON.stringify(daten, null, 2)], { type: 'application/json' });
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = dateiName(aktiveSitzung);
        link.click();
        if (typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(url);
        }
      }
    } finally {
      setHerunterladenLaeuft(false);
    }
  };

  const senden = async () => {
    if (!ziel) return;
    setSendenStatus('laeuft');
    try {
      const daten = await spur.buildExport({ session: aktiveSitzungId });
      const blob = new Blob([JSON.stringify(daten, null, 2)], { type: 'application/json' });
      await sendeSpur(ziel, dateiName(aktiveSitzung), blob);
      setSendenStatus('erfolg');
      setTimeout(() => setSendenStatus('bereit'), 4000);
    } catch {
      setSendenStatus('fehler');
      setTimeout(() => setSendenStatus('bereit'), 4000);
    }
  };

  const loeschen = async () => {
    setLoeschStatus('laeuft');
    await spur.clear();
    await ladeDaten();
    setLoeschStatus('fertig');
  };

  const importieren = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus('laeuft');
    try {
      const text =
        typeof file.text === 'function'
          ? await file.text()
          : await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsText(file);
            });
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = load(text);
      }
      await spur.importData(parsed);
      await ladeDaten();
      setImportStatus('erfolg');
      setTimeout(() => setImportStatus('bereit'), 3000);
    } catch {
      setImportStatus('fehler');
      setTimeout(() => setImportStatus('bereit'), 3000);
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const neueSitzungErstellen = async () => {
    const sId = generiereSitzungsName(slug);
    await spur.newSession(sId);
    await ladeDaten();
  };

  const wechsleSitzung = async (id: string) => {
    await spur.switchSession(id);
    await ladeDaten();
  };

  const loescheSitzung = async (id: string) => {
    await spur.deleteSession(id);
    await ladeDaten();
  };

  const beginneUmbenennen = (s: Session) => {
    setUmbenennenId(s.id);
    setUmbenennenWert(s.name ?? '');
  };

  const speichereUmbenennen = async () => {
    if (umbenennenId) {
      await spur.renameSession(umbenennenId, umbenennenWert.trim());
      await ladeDaten();
    }
    setUmbenennenId(null);
  };

  const anzahlEreignisse = zusammenfassung?.events.reduce((summe, e) => summe + e.count, 0) ?? 0;

  return (
    <div
      ref={fensterRef}
      className="datenspende-dialog"
      role="dialog"
      aria-labelledby="datenspende-titel"
      style={{ left: pos.left, top: pos.top, right: 'auto' }}
    >
      <div className="datenspende-kopf" onPointerDown={startZiehen}>
        <h3 id="datenspende-titel">{t('datenspende-titel')}</h3>
        <button
          type="button"
          className="datenspende-schliessen"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={zu}
          aria-label={t('schliessen')}
        >
          ✕
        </button>
      </div>
      <p className="einstellungen-intro datenspende-motto">{t('datenspende-motto')}</p>

      <div className="einstellungen-abschnitt">
        <h4>{t('datenspende-verfolgung-titel')}</h4>
        <p className="einstellungen-intro">{t('datenspende-verfolgung-intro')}</p>
        {/* Kürzel und Aufzeichnungsschalter teilen sich eine Zeile, um Platz
          * zu sparen; der Abschnitts-Titel des Kürzels lebt als Tooltip weiter. */}
        <div className="slug-zeile">
          <span className="slug-wert" title={t('datenspende-slug-titel')}>
            {slug}
          </span>
          <button
            type="button"
            className="knopf leise"
            onClick={() => {
              const neu = wechsleSlug();
              setSlug(neu);
            }}
          >
            {t('datenspende-slug-aendern')}
          </button>
          <label className="einstellungen-schalter">
            <input type="checkbox" checked={verfolgungAn} onChange={(e) => umschalten(e.target.checked)} />
            <span className="kippe"></span>
            {t('datenspende-verfolgung-schalter')}
          </label>
        </div>
      </div>

      <div className="einstellungen-abschnitt">
        <div className="sitzungen-kopf">
          <h4>{t('datenspende-sitzungen-titel')}</h4>
          <button type="button" className="knopf leise" onClick={neueSitzungErstellen}>
            + {t('datenspende-neue-sitzung')}
          </button>
        </div>

        {sitzungen.length > 0 && (
          <ul className="sitzungen-liste">
            {[...sitzungen].sort((a, b) => b.start - a.start).map((s) => {
              const istAktiv = s.id === aktiveSitzungId;
              const wirdUmbenannt = umbenennenId === s.id;
              return (
                <li key={s.id} className={`sitzung-karte ${istAktiv ? 'aktiv' : ''}`}>
                  <div className="sitzung-info">
                    {/* Der ✎-Knopf editiert nur den Anhang hinter dem
                      * Zeitstempel — leer gesetzt nimmt er den Anhang zurück. */}
                    {wirdUmbenannt ? (
                      <>
                        <span className="sitzung-name">{s.id}_</span>
                        <input
                          className="sitzung-name-eingabe"
                          value={umbenennenWert}
                          autoFocus
                          placeholder={t('datenspende-name-platzhalter')}
                          onChange={(e) => setUmbenennenWert(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void speichereUmbenennen();
                            if (e.key === 'Escape') setUmbenennenId(null);
                          }}
                          onBlur={speichereUmbenennen}
                        />
                      </>
                    ) : (
                      <span className="sitzung-name">{s.name ? `${s.id}_${s.name}` : s.id}</span>
                    )}
                    {istAktiv && <span className="sitzung-badge">{t('datenspende-sitzung-aktiv')}</span>}
                  </div>
                  <div className="sitzung-aktionen">
                    {!wirdUmbenannt && (
                      <button
                        type="button"
                        className="knopf leise umbenennen-knopf"
                        onClick={() => beginneUmbenennen(s)}
                        title={t('datenspende-umbenennen')}
                        aria-label={t('datenspende-umbenennen')}
                      >
                        ✎
                      </button>
                    )}
                    {!istAktiv && (
                      <button type="button" className="knopf leise" onClick={() => wechsleSitzung(s.id)}>
                        {t('datenspende-sitzung-aktivieren')}
                      </button>
                    )}
                    <button
                      type="button"
                      className="knopf leise loeschen-knopf"
                      onClick={() => loescheSitzung(s.id)}
                      title={t('feedback-loeschen')}
                      aria-label={t('feedback-loeschen')}
                    >
                      ✕
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {anzahlEreignisse === 0 ? (
          <p className="einstellungen-intro">{t('datenspende-sitzung-leer')}</p>
        ) : (
          <>
            <p className="einstellungen-intro">{tf('datenspende-sitzung-ereignisse', { n: anzahlEreignisse })}</p>
            {zusammenfassung && zusammenfassung.sections.length > 0 && (
              <ul className="verfolgung-abschnitte">
                {[...zusammenfassung.sections]
                  .sort((a, b) => b.dwellMs - a.dwellMs)
                  .slice(0, 5)
                  .map((s) => (
                    <li key={s.name}>
                      <span className="va-name">{s.name}</span>
                      <span className="va-zahl">{tf('datenspende-sitzung-besuche', { n: s.visits })}</span>
                      <span className="va-zeit">{zahl(s.activeMs / 1000, 0)}s</span>
                    </li>
                  ))}
              </ul>
            )}
            {zusammenfassung && zusammenfassung.hurdles.length > 0 && (
              <p className="einstellungen-intro">
                {tf('datenspende-sitzung-stolperstellen', { n: zusammenfassung.hurdles.length })}
              </p>
            )}
            <details className="datenspende-ansehen">
              <summary>{t('datenspende-ansehen')}</summary>
              <DatenspendeListe sessionId={aktiveSitzungId} aktualisierung={aktualisierung} />
            </details>
          </>
        )}
      </div>

      <div className="einstellungen-verfolgung-aktionen">
        {ziel && (
          <button
            type="button"
            className="knopf stark"
            onClick={senden}
            disabled={sendenStatus === 'laeuft' || anzahlEreignisse === 0}
            aria-live="polite"
          >
            {sendenStatus === 'laeuft'
              ? t('datenspende-senden-laeuft')
              : sendenStatus === 'erfolg'
                ? t('datenspende-senden-erfolg')
                : sendenStatus === 'fehler'
                  ? t('datenspende-senden-fehler')
                  : t('datenspende-senden')}
          </button>
        )}
        <button
          type="button"
          className="knopf"
          onClick={herunterladen}
          disabled={herunterladenLaeuft || anzahlEreignisse === 0}
          aria-live="polite"
          aria-label={herunterladenLaeuft ? t('datenspende-herunterladen-laeuft') : t('datenspende-herunterladen-aria')}
        >
          {herunterladenLaeuft ? t('datenspende-herunterladen-laeuft') : t('datenspende-herunterladen')}
        </button>
        <button
          type="button"
          className="knopf leise"
          onClick={() => fileInputRef.current?.click()}
          disabled={importStatus === 'laeuft'}
          aria-live="polite"
          aria-label={t('datenspende-importieren-aria')}
        >
          {importStatus === 'laeuft'
            ? '...'
            : importStatus === 'erfolg'
              ? t('datenspende-importieren-erfolg')
              : importStatus === 'fehler'
                ? t('datenspende-importieren-fehler')
                : t('datenspende-importieren')}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.yaml,.yml,application/json,text/yaml,application/x-yaml"
          style={{ display: 'none' }}
          onChange={importieren}
        />
        <button
          type="button"
          className="knopf leise"
          onClick={loeschen}
          disabled={loeschStatus === 'laeuft' || anzahlEreignisse === 0}
          aria-live="polite"
          aria-label={
            loeschStatus === 'laeuft'
              ? t('datenspende-loeschen-laeuft')
              : loeschStatus === 'fertig'
                ? t('datenspende-loeschen-fertig')
                : t('datenspende-loeschen-aria')
          }
        >
          {loeschStatus === 'laeuft'
            ? t('datenspende-loeschen-laeuft')
            : loeschStatus === 'fertig'
              ? t('datenspende-loeschen-fertig')
              : t('datenspende-loeschen')}
        </button>
      </div>
    </div>
  );
}
