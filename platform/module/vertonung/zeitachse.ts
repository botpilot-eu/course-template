/*
 * Die Zeitrechnung der Wiedergabe — bewusst ohne DOM, ohne Timer, ohne
 * Zustand: reine Funktionen über Ereignisliste, Zeigerbahn und Einblendungen.
 * So lässt sich das Heikle (feuert jedes Ereignis genau einmal? sitzt der
 * Zeiger auf einem anderen Bildschirm an der richtigen Stelle?) prüfen, ohne
 * eine Station zu rendern oder eine Tonspur abzuspielen.
 *
 * Die Uhr kommt von außen und ist die Tonspur (audio.currentTime), nicht
 * performance.now() — nur so kann zwischen gesprochenem Wort und Klick keine
 * Drift auflaufen, auch nicht nach einer Pause.
 */
import { istEingeblendet, type Ereignis, type Medienmarke, type Zeigerbahn, type Zeigerschritt } from './typen';

export interface Punkt {
  x: number;
  y: number;
}

export interface Fenstermass {
  breite: number;
  hoehe: number;
}

/* ---- Ereignisse ---- */

export function sortiere(ereignisse: Ereignis[]): Ereignis[] {
  return [...ereignisse].sort((a, b) => a.ms - b.ms);
}

/*
 * Alle Ereignisse aus dem halboffenen Fenster (vonMs, bisMs] — halboffen,
 * damit ein Bildlauf über dieselbe Stelle kein Ereignis doppelt feuert und
 * ein Ereignis bei exakt 0 ms nicht verschluckt wird (dafür startet die
 * Wiedergabe mit vonMs = -1).
 */
export function faellig(ereignisse: Ereignis[], vonMs: number, bisMs: number): Ereignis[] {
  if (bisMs <= vonMs) return [];
  return sortiere(ereignisse).filter((e) => e.ms > vonMs && e.ms <= bisMs);
}

/* ---- Zeigerbahn ---- */

/*
 * Aus den rohen Zeigerpunkten der Aufnahme wird ein festes Zeitraster mit
 * Differenzen. Das Raster erlaubt es, den Punkt zu einer Zeit ohne Suche zu
 * finden; die Differenzen und die zusammengefassten Stillstände halten das
 * JSON klein. Der erste rohe Punkt bestimmt abMs — davor gibt es keinen
 * Zeiger, weil die Bahn erst mit dem ersten Klick beginnt.
 */
export function packeBahn(roh: { ms: number; x: number; y: number }[], abstandMs: number): Zeigerbahn {
  if (roh.length === 0) return { abstandMs, punkte: [] };
  const sortiert = [...roh].sort((a, b) => a.ms - b.ms);
  const abMs = Math.round(sortiert[0].ms);
  const bis = sortiert[sortiert.length - 1].ms;
  const anzahl = Math.floor((bis - abMs) / abstandMs) + 1;
  const punkte: Zeigerschritt[] = [];
  let lauf = 0;
  let vorherX = 0;
  let vorherY = 0;
  /* Offener Stillstandszähler am Ende von punkte, oder 0. */
  let ruhe = 0;

  const schiebe = (schritt: [number, number]) => {
    if (schritt[0] === 0 && schritt[1] === 0) {
      ruhe++;
      return;
    }
    if (ruhe > 0) {
      punkte.push(ruhe);
      ruhe = 0;
    }
    punkte.push(schritt);
  };

  for (let i = 0; i < anzahl; i++) {
    const zeit = abMs + i * abstandMs;
    while (lauf + 1 < sortiert.length && sortiert[lauf + 1].ms <= zeit) lauf++;
    const x = Math.round(sortiert[lauf].x);
    const y = Math.round(sortiert[lauf].y);
    if (i === 0) punkte.push([x, y]);
    else schiebe([x - vorherX, y - vorherY]);
    vorherX = x;
    vorherY = y;
  }
  if (ruhe > 0) punkte.push(ruhe);

  return { abstandMs, abMs, punkte };
}

export function entpackeBahn(bahn: Zeigerbahn): Punkt[] {
  const aus: Punkt[] = [];
  let x = 0;
  let y = 0;
  for (const schritt of bahn.punkte) {
    if (typeof schritt === 'number') {
      /* Stillstand: denselben Punkt so oft wiederholen, wie gezählt wurde. */
      for (let k = 0; k < schritt; k++) aus.push({ x, y });
      continue;
    }
    const [dx, dy] = schritt;
    if (aus.length === 0) {
      x = dx;
      y = dy;
    } else {
      x += dx;
      y += dy;
    }
    aus.push({ x, y });
  }
  return aus;
}

/*
 * Zeigerposition zu einer Zeit, linear zwischen den Rasterpunkten
 * interpoliert — sonst ruckelt der Zeiger im Rastertakt sichtbar. Vor abMs
 * gibt es keinen Zeiger (die Bahn hat noch nicht begonnen); nach dem letzten
 * Punkt bleibt er stehen.
 */
export function zeigerBei(punkte: Punkt[], abstandMs: number, ms: number, abMs = 0): Punkt | null {
  if (punkte.length === 0 || ms < abMs) return null;
  const genau = (ms - abMs) / abstandMs;
  const i = Math.floor(genau);
  if (i >= punkte.length - 1) return punkte[punkte.length - 1];
  const anteil = genau - i;
  const a = punkte[i];
  const b = punkte[i + 1];
  return { x: a.x + (b.x - a.x) * anteil, y: a.y + (b.y - a.y) * anteil };
}

/*
 * Die Bahn ist in CSS-Pixeln des Aufnahmefensters aufgezeichnet. Spielt der
 * Dozent auf einem anderen Bildschirm ab, sitzt der Zeiger sonst neben allem,
 * worauf er zeigen soll.
 */
export function skaliere(p: Punkt, von: Fenstermass, nach: Fenstermass): Punkt {
  if (von.breite <= 0 || von.hoehe <= 0) return p;
  /* Gleich große Fenster sind der Normalfall (dieselbe Person spielt ihre
   * eigene Aufnahme nach). Dann ohne Rechnung durchreichen, sonst schiebt
   * die Fließkomma-Ungenauigkeit den Zeiger um Bruchteile eines Pixels. */
  if (von.breite === nach.breite && von.hoehe === nach.hoehe) return p;
  return { x: (p.x / von.breite) * nach.breite, y: (p.y / von.hoehe) * nach.hoehe };
}

/* Ab wann die Abweichung erwähnenswert ist: 10 % in einer Richtung. */
export function fensterWeichtAb(von: Fenstermass, nach: Fenstermass): boolean {
  if (von.breite <= 0 || von.hoehe <= 0) return false;
  return Math.abs(von.breite - nach.breite) / von.breite > 0.1 || Math.abs(von.hoehe - nach.hoehe) / von.hoehe > 0.1;
}

/* ---- Einblendungen ---- */

/* Die zuletzt begonnene Einblendung gewinnt, wenn sich zwei überlappen —
 * so wie ein Vortragender die nächste Folie über die vorige legt. Einträge
 * ohne Zeiten sind ausgeblendet und zählen nicht mit. */
export function medienBei(medien: Medienmarke[], ms: number): Medienmarke | undefined {
  let treffer: Medienmarke | undefined;
  for (const m of medien) {
    if (!istEingeblendet(m)) continue;
    if (ms >= m.abMs! && ms < m.bisMs! && (treffer === undefined || m.abMs! >= treffer.abMs!)) treffer = m;
  }
  return treffer;
}
