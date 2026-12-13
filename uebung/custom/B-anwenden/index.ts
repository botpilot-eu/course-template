/*
 * Die eigenen Bausteine der Übung B (Verzeichnis content/de/B-anwenden).
 * Nur die hier eingetragenen Namen darf eine tab.yaml dieser Übung unter
 * `custom:` verwenden. Der Verzeichnisname hier muss exakt dem der Übung
 * unter content/de/ entsprechen.
 */
import type { BlockKomponente } from '@platform';
import { Zaehler } from '../beispiel/Zaehler';

export const bloecke: Record<string, BlockKomponente> = {
  'beispiel/zaehler': Zaehler,
};
