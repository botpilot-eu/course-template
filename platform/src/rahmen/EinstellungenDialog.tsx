/*
 * Einstellungsdialog — Kopf, Sprachwahl und Fuß gehören der Plattform;
 * alles andere tragen die angemeldeten Werkzeuge bei (siehe
 * werkzeuge/registry.ts).
 *
 * Vorher standen hier die vollständige Sitzungsverwaltung von spur
 * (Anlegen, Wechseln, Löschen, Import, Export) und <ChatEinstellungen/>
 * namentlich im Markup — die Plattform kannte damit die API zweier Module.
 * spurs Abschnitt ist inzwischen ganz ausgezogen: Datenspende hat ein
 * eigenes Verwaltungsfenster (module/spur/DatenspendeFenster.tsx, aufgerufen
 * über sein eigenes Symbol, nicht über diesen Dialog). Chat bleibt hier,
 * bei module/chat/ChatEinstellungen.tsx.
 */
import { useEffect, useState } from 'react';
import { SPRACHE, istMehrsprachigesPaket, spracheName, verfuegbareSprachen, wechsleSprache } from '../sprache';
import { THEMA, THEMEN, istMehrThemenPaket, wechsleThema } from '../thema';
import { t } from '../texte';
import { werkzeuge } from '../werkzeuge/registry';

export function EinstellungenDialog({ zu }: { zu: () => void }) {
  /* Lokaler Zustand, damit der aktive Knopf sofort umspringt — ein
   * Themenwechsel ändert nur das data-thema-Attribut, keinen React-Baum,
   * darum gibt es (anders als bei der Sprache) keinen globalen Remount. */
  const [thema, setThema] = useState(THEMA);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') zu();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [zu]);

  return (
    <div className="einstellungen-overlay" onClick={zu} role="dialog" aria-modal="true" aria-labelledby="einstellungen-titel">
      <div className="einstellungen-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="einstellungen-kopf">
          <h3 id="einstellungen-titel">⚙️ {t('einstellungen-titel')}</h3>
          <button type="button" className="einstellungen-schliessen" onClick={zu} aria-label={t('schliessen')}>
            ✕
          </button>
        </div>
        {istMehrsprachigesPaket() && (
          <div className="einstellungen-sprachen">
            <h4>{t('einstellungen-sprache-titel')}</h4>
            <p className="einstellungen-intro">{t('einstellungen-sprache-intro')}</p>
            <div className="sprachwahl">
              {verfuegbareSprachen().map((id) => (
                <button
                  type="button"
                  key={id}
                  className={SPRACHE === id ? 'aktiv' : ''}
                  aria-pressed={SPRACHE === id}
                  onClick={() => wechsleSprache(id)}
                >
                  {spracheName(id)}
                </button>
              ))}
            </div>
          </div>
        )}

        {istMehrThemenPaket() && (
          <div className="einstellungen-thema">
            <h4>{t('einstellungen-thema-titel')}</h4>
            <p className="einstellungen-intro">{t('einstellungen-thema-intro')}</p>
            <div className="sprachwahl">
              {THEMEN().map((id) => (
                <button
                  type="button"
                  key={id}
                  className={thema === id ? 'aktiv' : ''}
                  aria-pressed={thema === id}
                  onClick={() => {
                    wechsleThema(id);
                    setThema(id);
                  }}
                >
                  {t(`thema-${id}`)}
                </button>
              ))}
            </div>
          </div>
        )}

        {werkzeuge().map(({ id, Einstellungen }) => (Einstellungen ? <Einstellungen key={id} /> : null))}

        <div className="einstellungen-fuss">
          <button type="button" className="knopf stark" onClick={zu} aria-label={t('schliessen')}>
            {t('schliessen')}
          </button>
        </div>
      </div>
    </div>
  );
}
