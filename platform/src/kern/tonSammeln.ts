/*
 * Sammelt die ton:-Bausteine eines Tabs in Lesereihenfolge — erst werk.voll,
 * sonst werk.links gefolgt von werk.rechts. Diese Reihenfolge ist die
 * Abspielreihenfolge von "Alles abspielen" (siehe rahmen/TonLeiste.tsx) und
 * die Nummerierung, die BlockRenderer.tsx den einzelnen Ton-Icons mitgibt —
 * beide Stellen müssen dieselbe Zählung benutzen.
 */
import type { Block, Tab } from '../inhalt/schema';
import type { TonEintrag } from './tonSpieler';

function tonBloecke(bloecke: Block[]): TonEintrag[] {
  return bloecke.filter((b): b is Extract<Block, { ton: TonEintrag }> => 'ton' in b).map((b) => b.ton);
}

export function zaehleTon(bloecke: Block[]): number {
  return tonBloecke(bloecke).length;
}

export function sammleTon(tab: Tab): TonEintrag[] {
  if (tab.werk.voll.length > 0) return tonBloecke(tab.werk.voll);
  return [...tonBloecke(tab.werk.links), ...tonBloecke(tab.werk.rechts)];
}
