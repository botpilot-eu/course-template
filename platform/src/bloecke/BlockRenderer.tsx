/*
 * Spielt eine Baustein-Liste aus tab.yaml ab. Die sieben Blocktypen:
 * md (Prosa), merk (Merksatz), weiter (Weiter-Knopf), abzweig (Umweg),
 * custom (Übungs-Code), bild (Bild), ton (Audiodatei).
 * `wenn: erledigt` blendet einen Baustein erst nach erfülltem Auftrag ein.
 */
import type { Block } from '../inhalt/schema';
import { nutzeStation } from '../zustand/StationContext';
import { findeCustomBlock } from './blockRegistry';
import { Markdown } from './Markdown';
import { Merk } from '../rahmen/Merk';
import { WeiterKnopf } from '../rahmen/WeiterKnopf';
import { Abzweig } from '../rahmen/Abzweig';
import { Bild } from './Bild';
import { Ton } from './Ton';

export function BlockListe({
  bloecke,
  uebungsDir,
  tonStartIndex = 0,
}: {
  bloecke: Block[];
  uebungsDir: string;
  /* Laufender Zähler aller ton:-Bausteine der Station (siehe
   * kern/tonSammeln.ts) — links fängt bei 0 an, rechts dort, wo links
   * aufgehört hat, damit "Alles abspielen" beide Spalten in Lesereihenfolge
   * durchläuft. */
  tonStartIndex?: number;
}) {
  const { erledigt } = nutzeStation();
  let tonZaehler = tonStartIndex;
  return (
    <>
      {bloecke.map((block, i) => {
        if (block.wenn === 'erledigt' && !erledigt) return null;
        if ('md' in block) return <Markdown key={i} text={block.md} />;
        if ('merk' in block) return <Merk key={i} art={block.merk.art} text={block.merk.text} titel={block.merk.titel} />;
        if ('weiter' in block) return <WeiterKnopf key={i} text={block.weiter.text} ziel={block.weiter.ziel} />;
        if ('abzweig' in block) return <Abzweig key={i} {...block.abzweig} />;
        if ('bild' in block) return <Bild key={i} {...block.bild} />;
        if ('ton' in block) return <Ton key={i} {...block.ton} index={tonZaehler++} />;
        const Komponente = findeCustomBlock(uebungsDir, block.custom);
        return <Komponente key={i} params={block.params} />;
      })}
    </>
  );
}
