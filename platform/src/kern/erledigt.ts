/*
 * Meldet, wenn eine Übung ihre letzte Station erledigt hat.
 *
 * Die Plattform kennt kein Modul namentlich (siehe werkzeuge/registry.ts) —
 * UebungsSeite.tsx darf also nicht einfach module/spur importieren, um die
 * Datenspende-Einladung auszulösen. Ein Hörerregister dreht die Richtung
 * um, genau wie module/spur/ereignisse.ts es für "Sitzungsdaten geändert"
 * tut: die Plattform sagt nur an, dass eine Übung fertig ist, und weiß
 * nicht, wer zuhört. module/spur/offen.ts meldet sich hier an.
 */
const hoerer = new Set<(uebungId: string) => void>();

export function beiUebungErledigt(fn: (uebungId: string) => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

export function meldeUebungErledigt(uebungId: string): void {
  for (const fn of hoerer) fn(uebungId);
}
