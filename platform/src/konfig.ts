/*
 * Was eine App der Plattform über sich sagen muss.
 *
 * Bis zur Extraktion standen diese Werte fest im Plattformcode: die Liste
 * der drei Sprachen samt ihrer Eigennamen in sprache.ts, das Vite-`define`
 * __SPRACHE__ ebendort, und der Schlüsselpräfix 'modern-' verstreut über
 * sechs Module. Das eine war die Sprachauswahl genau dieser Serie, das
 * andere ihr Name.
 *
 * konfiguriere() ruft die App in ihrem Einstieg, vor allem anderen — siehe
 * modern/src/konfig.ts und die Importreihenfolge in modern/src/main.tsx.
 *
 * Die Vorgaben sind bewusst nüchtern (eine Sprache, Präfix 'uebung-') und
 * nicht die Werte von uebung/modern: eine vergessene Konfiguration soll
 * auffallen und nicht versehentlich in fremde Speicherschlüssel schreiben.
 */

export interface Konfiguration {
  /* Sprachkürzel in der Reihenfolge, in der der Umschalter sie anbietet. */
  sprachen: readonly string[];
  /* Eigennamen — in jeder UI-Sprache gleich, damit man die eigene findet. */
  namen: Record<string, string>;
  /* Kurzform für enge Umschalter (z. B. im Feedback-Fenster). */
  kurz: Record<string, string>;
  /* Wert für <html lang>; mehrere Sprachkürzel dürfen dasselbe liefern. */
  htmlLang: Record<string, string>;
  /* Startsprache, oder 'alle' für Umschalten zur Laufzeit. */
  start: string;
  /* Verzeichnisname des Content-Baums, nach dem die Sprachbäume gruppiert
   * werden (…/<wurzel>/<sprache>/…). */
  inhaltsWurzel: string;
  /*
   * Präfix aller localStorage-Schlüssel der Plattform und ihrer Module.
   * Für uebung/modern 'modern-', denn diese Schlüssel liegen auf den
   * Geräten der Lernenden und tragen ihren Fortschritt — ein anderer
   * Präfix hieße: Fortschritt weg.
   */
  speicherPraefix: string;
  /*
   * Themen, die der Einstellungsdialog anbietet (siehe thema.ts). Vorgabe:
   * nur 'dunkel' — dann erscheint kein Umschalter, und tokens.css liest
   * seine Werte aus dem unangetasteten :root (die dunkle Serienfarbe, wie
   * bisher). Eine App mit einem hellen Ausgangsmaterial (z. B. uebung/makro)
   * setzt themen: ['hell', 'dunkel'] und themaVorgabe: 'hell'.
   */
  themen: readonly string[];
  themaVorgabe: string;
  /*
   * Ziel für den anonymen Upload der Datenspende (module/spur/upload.ts).
   * Ohne diesen Eintrag zeigt das Datenspende-Fenster keinen Senden-Knopf —
   * Herunterladen bleibt immer möglich. `prefix` und `ordner` bilden die
   * Ziel-URL: https://<prefix>botpilotfiles.s3.amazonaws.com/input/<ordner>/<datei>
   */
  datenspende?: { prefix: string; ordner: string };
}

const VORGABE: Konfiguration = {
  sprachen: ['de'],
  namen: { de: 'Deutsch' },
  kurz: { de: 'de' },
  htmlLang: { de: 'de' },
  start: 'de',
  inhaltsWurzel: 'content',
  speicherPraefix: 'uebung-',
  themen: ['dunkel'],
  themaVorgabe: 'dunkel',
};

let aktuell: Konfiguration = VORGABE;

export function konfiguriere(teil: Partial<Konfiguration>): void {
  aktuell = { ...VORGABE, ...teil };
}

export function konfig(): Konfiguration {
  return aktuell;
}

/*
 * Ein Speicherschlüssel mit dem Präfix der App. Alle localStorage-Zugriffe
 * der Plattform und der Module gehen hier durch — so steht der Präfix an
 * genau einer Stelle, und vertonung/zustand.ts kann die Familien abfragen,
 * deren Werte es bei einer Aufnahme sichert.
 */
export function speicher(name: string): string {
  return aktuell.speicherPraefix + name;
}
