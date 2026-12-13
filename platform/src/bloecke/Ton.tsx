/*
 * Eine Audiodatei im Arbeitsbereich (ton:-Baustein, siehe inhalt/schema.ts) —
 * nur noch ein Lautsprecher-Icon an dieser Stelle im Text; gespielt wird in
 * der einen TonLeiste am Kopf des Arbeitsbereichs (rahmen/TonLeiste.tsx,
 * kern/tonSpieler.ts). index zählt alle ton:-Bausteine der Station durch
 * (siehe kern/tonSammeln.ts) — BlockRenderer.tsx gibt ihn mit.
 */
import { useSyncExternalStore } from 'react';
import { tonAbo, tonSnapshot, tonSpiele } from '../kern/tonSpieler';
import { tf } from '../texte';

export function Ton({ titel, dauer, index }: { quelle: string; titel: string; dauer?: string; index: number }) {
  const snap = useSyncExternalStore(tonAbo, tonSnapshot);
  const aktiv = snap.index === index;
  return (
    <span className="ton-stelle" data-an={aktiv ? 'ja' : 'nein'} data-ton-index={index}>
      <button
        type="button"
        className="ton-icon"
        aria-label={tf('ton-symbol-aria', { titel })}
        aria-pressed={aktiv && snap.spielend}
        onClick={() => tonSpiele(index)}
      >
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="4 8 8 8 13 4 13 20 8 16 4 16 4 8" />
          <path d="M17 8a5 5 0 0 1 0 8" />
          <path d="M19.5 5.5a9 9 0 0 1 0 13" />
        </svg>
      </button>
      <span className="ton-stelle-titel">
        {titel}
        {dauer && <span className="ton-stelle-dauer"> · {dauer}</span>}
      </span>
    </span>
  );
}
