/*
 * Was diese App der Plattform über sich sagt. Muss vor allem anderen
 * ausgewertet werden — deshalb importieren ./inhalt, ./bloecke und
 * ./werkzeuge diese Datei als Erstes, und main.tsx zieht sie über sie herein.
 *
 * speicherPraefix: unter <praefix>fortschritt-<Übung> und
 * <praefix>werte-<Übung>-<Station> liegt der Lernfortschritt im Browser der
 * Lernenden. Einmal veröffentlicht, darf er sich nicht mehr ändern — sonst
 * ist der Fortschritt aller Lernenden weg. Wer die Vorlage forkt, setzt ihn
 * VOR der ersten Veröffentlichung auf einen eigenen Wert (z. B. 'statistik-')
 * und ändert den Schlüssel in index.html ('uebung-thema') mit.
 *
 * themen/themaVorgabe: hell und dunkel, Start hell; umschaltbar in den
 * Einstellungen (siehe @platform/thema).
 */
import { konfiguriere } from '@platform/konfig';
import { uebernimmSprachKonfiguration } from '@platform/sprache';
import { uebernimmThemaKonfiguration } from '@platform/thema';

konfiguriere({
  sprachen: ['de'],
  namen: { de: 'Deutsch' },
  kurz: { de: 'de' },
  htmlLang: { de: 'de' },
  start: 'de',
  inhaltsWurzel: 'content',
  speicherPraefix: 'uebung-',
  themen: ['hell', 'dunkel'],
  themaVorgabe: 'hell',
  /* Ziel des Datenspende-Uploads (module/spur/upload.ts, siehe
   * platform/datenspende.md): ein PUT in den S3-Bucket
   * <prefix>botpilotfiles, Ordner input/<ordner>/. `prefix` bleibt leer,
   * bis ein eigenes Tenant-Präfix feststeht. */
  datenspende: { prefix: '', ordner: 'spur' },
});

uebernimmSprachKonfiguration();
uebernimmThemaKonfiguration();
