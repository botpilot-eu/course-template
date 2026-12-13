/*
 * „Die aufgezeichneten Daten haben sich geändert" — nach dem Anlegen,
 * Wechseln oder Löschen einer Sitzung, nach einem Import, und einmal beim
 * Öffnen des Einstellungsabschnitts.
 *
 * Warum es das gibt: feedback speichert seine Einträge als spur-Ereignisse
 * und muss sie nach so einem Wechsel neu einlesen. Vorher rief spurs
 * Datenladung dafür direkt ladeFeedbacksFuerSitzung() auf — damit hätte
 * spur nach der Modultrennung feedback importieren müssen, obwohl feedback
 * bereits spur importiert. Ein Hörerregister dreht die Richtung um: spur
 * sagt nur an, dass sich etwas geändert hat, und weiß nicht, wer zuhört.
 */
const hoerer = new Set<() => void>();

export function beiSitzungsdatenWechsel(fn: () => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

export function meldeSitzungsdatenWechsel(): void {
  for (const fn of hoerer) fn();
}
