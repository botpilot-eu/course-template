/*
 * Sortierbrett — eigene Ansicht: die Merk-Aussagen der Übung als Karten,
 * die in Fächer (Grundprinzip / Umgangssache / Wird besser / …) sortiert
 * werden. Daten aus karten.yaml der Übung; bei jedem Öffnen neu gemischt.
 */
import { useState } from 'react';
import type { Sortierbrett as SortierbrettDaten, SortierKarte } from '../inhalt/schema';
import { t, tf } from '../texte';

function mische(l: SortierKarte[]): { x: SortierKarte; i: number }[] {
  const a = l.map((x, i) => ({ x, i }));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function Sortierbrett({ daten, zurueck }: { daten: SortierbrettDaten; zurueck: () => void }) {
  /* Bei jedem Öffnen des Bretts neu auslosen */
  const [folge, setFolge] = useState(() => mische(daten.karten));
  const [wahl, setWahl] = useState<Record<number, string>>({});
  /* Ohne "runde:" in karten.yaml liegen alle Karten auf einmal da (B–F). */
  const proRunde = daten.runde ?? daten.karten.length;
  const [runde, setRunde] = useState(0);
  const runden = Math.ceil(folge.length / proRunde);
  const sichtbar = folge.slice(runde * proRunde, (runde + 1) * proRunde);

  const richtig = Object.entries(wahl).filter(([i, v]) => daten.karten[Number(i)].a === v).length;
  const gesetzt = Object.keys(wahl).length;
  const rundeGesetzt = sichtbar.filter(({ i }) => wahl[i] !== undefined).length;
  const rundeRichtig = sichtbar.filter(({ x, i }) => wahl[i] === x.a).length;
  const rundeFertig = rundeGesetzt === sichtbar.length && sichtbar.length > 0;
  const letzteRunde = runde >= runden - 1;
  const alleGesetzt = gesetzt === daten.karten.length && daten.karten.length > 0;

  const neuMischen = () => {
    setFolge(mische(daten.karten));
    setWahl({});
    setRunde(0);
  };
  const fachName = (id: string) => daten.faecher.find((f) => f.id === id)?.titel ?? id;
  return (
    <div className="brett">
      <div className="faecher" style={{ '--faecher': daten.faecher.length } as React.CSSProperties}>
        {daten.faecher.map((f) => (
          <div className="fach" data-a={f.id} key={f.id}>
            <h4>{f.titel}</h4>
            <p>{f.text}</p>
          </div>
        ))}
      </div>
      <p className="erklaer" style={{ marginBottom: 16 }}>
        {daten.intro}
      </p>
      {runden > 1 && <p className="rundezaehler">{tf('brett-runde', { nr: runde + 1, n: runden })}</p>}
      <div className="karten">
        {sichtbar.map(({ x: k, i }) => {
          const w = wahl[i];
          const ok = w ? w === k.a : null;
          return (
            <div className="karte" key={i} data-ok={ok === null ? '' : ok ? 'ja' : 'nein'}>
              <div className="kt">{k.t}</div>
              <div className="kwahl">
                {daten.faecher.map((f) => (
                  <button
                    key={f.id}
                    style={w === f.id ? { borderColor: `var(--${f.id})`, color: `var(--${f.id})` } : {}}
                    aria-pressed={w === f.id}
                    aria-label={tf('brett-fach-aria', { fach: f.titel })}
                    onClick={() => setWahl((x) => ({ ...x, [i]: f.id }))}
                  >
                    {f.titel}
                  </button>
                ))}
              </div>
              {w && (
                <div className="rueck">
                  <span className="tag" data-a={k.a}>
                    {ok ? t('brett-richtig') : `${t('brett-gehoert')} ${fachName(k.a)}`}
                  </span>
                  <div>{k.e}</div>
                  {k.bsp && (
                    <div className="bsp">
                      <div className="bz" data-g="nein">
                        <span className="bi">✗</span>
                        <span>{k.bsp.vage}</span>
                      </div>
                      <div className="bz" data-g="ja">
                        <span className="bi">✓</span>
                        <span>{k.bsp.genau}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {/* Zwischenstand: erst wenn die Runde vollständig gesetzt ist. Er trägt
          den Knopf in die nächste Runde — sonst stünden alle Karten auf einmal da. */}
      {runden > 1 && rundeFertig && (
        <div className="zwischenstand">
          <p>
            {letzteRunde
              ? tf('brett-fertig', { richtig, n: daten.karten.length })
              : tf('brett-zwischenstand', { richtig: rundeRichtig, gesetzt: rundeGesetzt })}
          </p>
          {letzteRunde ? (
            <button className="knopf" onClick={neuMischen} aria-label={t('brett-mischen-aria')}>
              {t('brett-mischen')}
            </button>
          ) : (
            <button className="knopf stark" onClick={() => setRunde((r) => r + 1)} aria-label={t('brett-naechste-aria')}>
              {t('brett-naechste')}
            </button>
          )}
        </div>
      )}
      <p className="punkte">
        {tf('brett-punkte', { gesetzt, n: daten.karten.length, richtig })}
        {/* Bei Runden steht der Knopf schon im Zwischenstand der letzten Runde. */}
        {alleGesetzt && runden === 1 && (
          <button className="knopf" style={{ marginLeft: 12 }} onClick={neuMischen} aria-label={t('brett-mischen-aria')}>
            {t('brett-mischen')}
          </button>
        )}
      </p>
      <button className="knopf stark gross" style={{ marginTop: 20 }} onClick={zurueck} aria-label={t('buch-zurueck-aria')}>
        {t('buch-zurueck')}
      </button>
    </div>
  );
}
