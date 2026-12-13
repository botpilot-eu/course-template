/*
 * Auflösung der Custom-Bausteine: je Übung eine Zuordnung von Namen auf
 * Komponenten; tab.yaml referenziert sie mit `custom: <name>`. Ein
 * unbekannter Name schlägt laut fehl und listet auf, was es gibt — das ist
 * die häufigste Autorenfehlerquelle.
 *
 * Bis zur Plattform-Extraktion sammelte diese Datei die Registries selbst
 * ein, mit import.meta.glob('/custom/*&#47;index.ts') — einem absoluten Pfad in
 * das Verzeichnis der App. Das kann eine Plattform nicht: sie kennt die
 * Ablage der App nicht. Die App reicht die Zuordnung jetzt über
 * setzeBloecke() herein (siehe modern/src/bloecke.ts).
 *
 * `quelle` steht nur in den Fehlermeldungen und nennt das Verzeichnis, in
 * dem Autoren nachsehen sollen — bei uebung/modern ist das "custom".
 */
import type { ComponentType } from 'react';

export type BlockKomponente = ComponentType<{ params: Record<string, unknown> }>;

export type BloeckeRegistry = Record<string, Record<string, BlockKomponente>>;

let alle: BloeckeRegistry = {};
let quelle = 'custom';

export function setzeBloecke(registry: BloeckeRegistry, quellVerzeichnis = 'custom'): void {
  alle = registry;
  quelle = quellVerzeichnis;
}

function registry(uebungsDir: string): Record<string, BlockKomponente> {
  const bloecke = alle[uebungsDir];
  if (!bloecke)
    throw new Error(
      `Für die Übung "${uebungsDir}" gibt es kein ${quelle}/${uebungsDir}/index.ts mit einem "bloecke"-Export. ` +
        `Vorhanden: ${Object.keys(alle).join(', ') || 'nichts'}`
    );
  return bloecke;
}

export function findeCustomBlock(uebungsDir: string, name: string): BlockKomponente {
  const bloecke = registry(uebungsDir);
  const komponente = bloecke[name];
  if (!komponente)
    throw new Error(
      `Custom-Baustein "${name}" ist in ${quelle}/${uebungsDir}/ nicht registriert. ` +
        `Bekannt: ${Object.keys(bloecke).join(', ') || 'keine'}`
    );
  return komponente;
}
