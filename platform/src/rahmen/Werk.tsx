/*
 * Arbeitsbereich — zweispaltig: links Anschauung/Bedienung,
 * rechts Ergebnis/Merksätze. Die Spalteninhalte kommen als
 * Baustein-Listen aus tab.yaml. Trägt die Station Tonspuren, steht die
 * TonLeiste (der eine Player der Station) oben, vor den Spalten.
 */
import { useMemo } from 'react';
import type { Tab } from '../inhalt/schema';
import { BlockListe } from '../bloecke/BlockRenderer';
import { TonLeiste } from './TonLeiste';
import { sammleTon, zaehleTon } from '../kern/tonSammeln';

export function Werk({
  tab,
  uebungsDir,
  naechsterSchritt,
}: {
  tab: Tab;
  uebungsDir: string;
  /* Wohin "Alles abspielen" geht, wenn die Station ihre letzte Tonspur
   * gespielt hat — von UebungsSeite.tsx anhand Weg und Kette berechnet;
   * undefined heißt: hier bleibt es stehen (siehe TonLeiste.tsx). */
  naechsterSchritt?: () => void;
}) {
  /* An "tab" gebunden statt an ein bei jedem Rendern neu gebautes Array —
   * TonLeiste betritt in einem Effekt über [eintraege] die Station neu
   * (setzt Position zurück); ohne Memo träfe das jeden Rerender, nicht nur
   * den Stationswechsel. */
  const tonListe = useMemo(() => sammleTon(tab), [tab]);
  const tonLeiste = <TonLeiste eintraege={tonListe} naechsterSchritt={naechsterSchritt} />;

  if (tab.werk.voll.length > 0)
    return (
      <div className="sp">
        {tonLeiste}
        <BlockListe bloecke={tab.werk.voll} uebungsDir={uebungsDir} />
      </div>
    );
  const tonInLinks = zaehleTon(tab.werk.links);
  return (
    <>
      {tonLeiste}
      <div className="werk">
        <div className="sp">
          <BlockListe bloecke={tab.werk.links} uebungsDir={uebungsDir} />
        </div>
        <div className="sp">
          <BlockListe bloecke={tab.werk.rechts} uebungsDir={uebungsDir} tonStartIndex={tonInLinks} />
        </div>
      </div>
    </>
  );
}
