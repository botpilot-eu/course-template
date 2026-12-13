/*
 * Auftragsband — Überschrift, Erklärabsatz und der Auftragskasten mit
 * höchstens drei Aufträgen. Auto-Häkchen kommen über gemeldete Signale,
 * Selbst-Häkchen per Klick (data-selbst).
 */
import { auftragErfuellt } from '../zustand/fortschritt';
import { nutzeStation } from '../zustand/StationContext';
import { Markdown, MarkdownZeile } from '../bloecke/Markdown';
import { t } from '../texte';

export function Auftragsband() {
  const { tab, signale, schalteSelbst } = nutzeStation();
  return (
    <div className="band">
      <div className="li">
        <h2>{tab.band.ueberschrift}</h2>
        {tab.band.einleitung && <Markdown text={tab.band.einleitung} />}
      </div>
      {tab.auftraege.length > 0 && (
      <div className="auftrag">
        <div className="at">
          {t('auftrag')}
          {tab.opt && <span style={{ color: 'var(--licht)' }}> {t('auftrag-frei')}</span>}
        </div>
        <ul className="liste">
          {tab.auftraege.map((a, i) => {
            const ok = auftragErfuellt(a, i, signale);
            const inhalt = (
              <>
                <span className="haken" aria-hidden="true">✓</span>
                <span className="txt">
                  <MarkdownZeile text={a.text} />
                </span>
              </>
            );
            return (
              <li key={i} data-ok={ok ? 'ja' : 'nein'} data-selbst={a.selbst ? 'ja' : 'nein'}>
                {a.selbst ? (
                  <button type="button" className="selbst-knopf" aria-pressed={ok} onClick={() => schalteSelbst(i)}>
                    {inhalt}
                  </button>
                ) : (
                  inhalt
                )}
              </li>
            );
          })}
        </ul>
      </div>
      )}
    </div>
  );
}
