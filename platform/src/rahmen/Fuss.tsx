/*
 * Fußbereich — der Ehrlichkeits-Hinweis der Übung („Der Mechanismus ist
 * echt …"), Schnellzugriffe und die Lizenzzeile (CC BY-SA).
 */
import { t } from '../texte';

export function Fuss({
  fusszeile,
  aufBuch,
}: {
  fusszeile?: string;
  aufBuch?: () => void;
}) {
  return (
    <>
      <div className="fuss">
        {fusszeile && <p className="hin">{fusszeile}</p>}
        {aufBuch && (
          <div className="fuss-aktionen">
            <button className="knopf" data-spur-target="buch" onClick={aufBuch} aria-label={t('hintergruende-lesen-aria')}>
              {t('hintergruende-lesen')}
            </button>
          </div>
        )}
      </div>
      <p className="copy">
        <a href={t('copy-url')} target="_blank" rel="noopener noreferrer">
          {t('copy-name')}
        </a>
        {' · '}
        <a href={t('lizenz-url')} target="_blank" rel="noopener noreferrer" title={t('lizenz-titel')}>
          {t('lizenz-name')}
        </a>
      </p>
    </>
  );
}
