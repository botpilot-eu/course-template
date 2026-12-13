/*
 * Die Custom-Bausteine dieser App.
 *
 * custom/<uebung>/index.ts exportiert `bloecke: Record<name, Komponente>`;
 * tab.yaml referenziert sie mit `custom: <name>`. Der Glob-Schlüssel ist
 * '/custom/<uebung>/index.ts'; Feld 2 nach dem Aufteilen an '/' ist der
 * Verzeichnisname, unter dem die Übung ihre Bausteine registriert
 * (uebungsDirs in lade.ts liefert denselben Namen).
 */
import './konfig';
import { setzeBloecke, type BlockKomponente } from '@platform/bloecke/blockRegistry';

interface CustomModul {
  bloecke?: Record<string, BlockKomponente>;
}

const module = import.meta.glob('/custom/*/index.ts', { eager: true }) as Record<string, CustomModul>;

setzeBloecke(
  Object.fromEntries(
    Object.entries(module)
      .map(([pfad, modul]) => [pfad.split('/')[2], modul.bloecke])
      .filter(([, bloecke]) => bloecke !== undefined) as [string, Record<string, BlockKomponente>][]
  )
);
