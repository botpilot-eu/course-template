/*
 * Gesäter Zufall, damit die Wiedergabe dasselbe zeigt wie die Aufnahme.
 *
 * Vier Stellen der Übungsserie würfeln: das Glücksrad
 * (src/platform/fach/gluecksrad.ts), das Mischen im Sortierbrett
 * (src/platform/rahmen/Sortierbrett.tsx), der Rechenkern von Übung F und eine
 * Anschauung in Übung E. Ohne Gegenmaßnahme dreht das Rad beim Abspielen auf
 * ein anderes Wort als in der Aufnahme, und die gesprochene Erklärung passt
 * nicht mehr zum Bild.
 *
 * Statt vier Komponenten um eine Zufallsquelle zu erweitern (vier Eingriffe
 * in fremden Code, plus alle künftigen Stellen, die jemand vergisst), wird
 * hier für die Dauer einer Aufnahme oder Wiedergabe Math.random selbst
 * ersetzt — ein Eingriff, an einer Stelle, mit garantierter Rücknahme.
 * Außerhalb von Aufnahme und Wiedergabe ist Math.random unangetastet.
 */

/* Mulberry32: 32 Bit Zustand, gute Streuung, sieben Zeilen. Mehr braucht ein
 * Glücksrad nicht. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function neuerSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

let echt: (() => number) | null = null;

export function baueEin(seed: number): void {
  if (echt === null) echt = Math.random;
  Math.random = mulberry32(seed);
}

export function baueAus(): void {
  if (echt === null) return;
  Math.random = echt;
  echt = null;
}

export function istEingebaut(): boolean {
  return echt !== null;
}
