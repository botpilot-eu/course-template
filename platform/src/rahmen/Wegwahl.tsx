/*
 * Wegwahl — Gründlich (Stationen der Reihe nach freischalten) oder
 * Schnellweg (alles offen, optionale Stationen blass).
 */
import { t } from '../texte';

export function Wegwahl({
  gruendlich,
  setzGruendlich,
}: {
  gruendlich: boolean;
  setzGruendlich: (g: boolean) => void;
}) {
  return (
    <>
      <div className="wegwahl" role="group" aria-label={t('wegwahl-aria')}>
        <button
          data-an={gruendlich ? 'ja' : 'nein'}
          aria-pressed={gruendlich}
          aria-label={t('gruendlich')}
          onClick={() => setzGruendlich(true)}
        >
          {t('gruendlich')}
        </button>
        <button
          data-an={!gruendlich ? 'ja' : 'nein'}
          aria-pressed={!gruendlich}
          aria-label={t('schnellweg')}
          onClick={() => setzGruendlich(false)}
        >
          {t('schnellweg')}
        </button>
      </div>
      <p className="wegtext">{gruendlich ? t('wegtext-gruendlich') : t('wegtext-schnellweg')}</p>
    </>
  );
}
