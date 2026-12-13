/*
 * Die Zeitrechnung der Wiedergabe, ohne DOM und ohne Ton geprüft: feuert
 * jedes Ereignis genau einmal und in der richtigen Reihenfolge, sitzt der
 * Zeiger auf einem anders großen Bildschirm an der gemeinten Stelle, und
 * überlebt die Zeigerbahn das Packen ins Zeitraster.
 *
 * Dazu der gesäte Zufall: er ist die Bedingung dafür, dass das Glücksrad
 * beim Abspielen auf dasselbe Wort dreht wie in der Aufnahme.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  entpackeBahn,
  faellig,
  fensterWeichtAb,
  medienBei,
  packeBahn,
  skaliere,
  sortiere,
  zeigerBei,
} from '@modul/vertonung/zeitachse';
import { baueAus, baueEin, istEingebaut, mulberry32 } from '@modul/vertonung/zufall';
import type { Ereignis, Medienmarke } from '@modul/vertonung/typen';

function e(ms: number, beschriftung: string): Ereignis {
  return { ms, art: 'klick', beschriftung };
}

describe('fällige Ereignisse', () => {
  const liste = [e(300, 'c'), e(100, 'a'), e(200, 'b')];

  it('liefert nur das Fenster, in Zeitreihenfolge', () => {
    expect(faellig(liste, 50, 250).map((x) => x.beschriftung)).toEqual(['a', 'b']);
  });

  it('feuert kein Ereignis zweimal, wenn die Fenster aneinandergrenzen', () => {
    const erst = faellig(liste, -1, 200).map((x) => x.beschriftung);
    const dann = faellig(liste, 200, 400).map((x) => x.beschriftung);
    expect(erst).toEqual(['a', 'b']);
    expect(dann).toEqual(['c']);
    expect([...erst, ...dann].length).toBe(liste.length);
  });

  it('nimmt ein Ereignis bei 0 ms mit', () => {
    expect(faellig([e(0, 'null')], -1, 10)).toHaveLength(1);
  });

  it('liefert nichts, wenn die Uhr stillsteht oder zurückläuft', () => {
    expect(faellig(liste, 200, 200)).toEqual([]);
    expect(faellig(liste, 300, 100)).toEqual([]);
  });

  it('lässt die Vorlage unangetastet', () => {
    const roh = [e(300, 'c'), e(100, 'a')];
    sortiere(roh);
    expect(roh.map((x) => x.ms)).toEqual([300, 100]);
  });
});

describe('Zeigerbahn', () => {
  it('kommt durch Packen und Entpacken unverändert zurück', () => {
    const roh = [
      { ms: 0, x: 100, y: 200 },
      { ms: 40, x: 110, y: 205 },
      { ms: 80, x: 130, y: 195 },
    ];
    const bahn = packeBahn(roh, 40);
    expect(entpackeBahn(bahn)).toEqual([
      { x: 100, y: 200 },
      { x: 110, y: 205 },
      { x: 130, y: 195 },
    ]);
  });

  it('speichert Differenzen, nicht Absolutwerte', () => {
    const bahn = packeBahn(
      [
        { ms: 0, x: 500, y: 500 },
        { ms: 40, x: 503, y: 498 },
      ],
      40
    );
    expect(bahn.punkte).toEqual([
      [500, 500],
      [3, -2],
    ]);
  });

  it('fasst Stillstand zu einem Zähler zusammen, statt Nullen zu wiederholen', () => {
    /* Eine Minute reden, ohne die Maus zu bewegen, dann ein Ruck. */
    const bahn = packeBahn(
      [
        { ms: 0, x: 10, y: 10 },
        { ms: 500, x: 20, y: 10 },
      ],
      100
    );
    expect(bahn.punkte).toEqual([[10, 10], 4, [10, 0]]);
    expect(entpackeBahn(bahn)).toHaveLength(6);
    expect(entpackeBahn(bahn).at(-1)).toEqual({ x: 20, y: 10 });
  });

  it('bleibt beim Entpacken deckungsgleich, egal wie viel Stillstand drinsteckt', () => {
    const roh = [
      { ms: 0, x: 5, y: 5 },
      { ms: 300, x: 5, y: 5 },
      { ms: 400, x: 9, y: 2 },
      { ms: 900, x: 9, y: 2 },
    ];
    const punkte = entpackeBahn(packeBahn(roh, 100));
    expect(punkte[0]).toEqual({ x: 5, y: 5 });
    expect(punkte[3]).toEqual({ x: 5, y: 5 });
    expect(punkte[4]).toEqual({ x: 9, y: 2 });
    expect(punkte.at(-1)).toEqual({ x: 9, y: 2 });
  });

  it('merkt sich, wann die Bahn beginnt — vorher gibt es keinen Zeiger', () => {
    /* Die Aufzeichnung der Bahn startet erst mit dem ersten Klick. */
    const bahn = packeBahn(
      [
        { ms: 4000, x: 100, y: 100 },
        { ms: 4100, x: 110, y: 100 },
      ],
      100
    );
    expect(bahn.abMs).toBe(4000);
    const punkte = entpackeBahn(bahn);
    expect(zeigerBei(punkte, 100, 3999, bahn.abMs)).toBeNull();
    expect(zeigerBei(punkte, 100, 4000, bahn.abMs)).toEqual({ x: 100, y: 100 });
    expect(zeigerBei(punkte, 100, 4050, bahn.abMs)).toEqual({ x: 105, y: 100 });
  });

  it('füllt Lücken mit dem zuletzt bekannten Punkt — eine stehende Maus meldet nichts', () => {
    const bahn = packeBahn(
      [
        { ms: 0, x: 10, y: 10 },
        { ms: 200, x: 50, y: 50 },
      ],
      40
    );
    expect(entpackeBahn(bahn)).toEqual([
      { x: 10, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 10 },
      { x: 50, y: 50 },
    ]);
  });

  it('erträgt eine Aufnahme ohne einen einzigen Zeigerpunkt', () => {
    expect(packeBahn([], 40).punkte).toEqual([]);
    expect(zeigerBei([], 40, 100)).toBeNull();
  });

  it('interpoliert zwischen den Rasterpunkten', () => {
    const punkte = [
      { x: 0, y: 0 },
      { x: 100, y: 200 },
    ];
    expect(zeigerBei(punkte, 40, 20)).toEqual({ x: 50, y: 100 });
    expect(zeigerBei(punkte, 40, 0)).toEqual({ x: 0, y: 0 });
  });

  it('bleibt nach dem letzten Punkt stehen und fehlt vor dem ersten', () => {
    const punkte = [
      { x: 1, y: 1 },
      { x: 9, y: 9 },
    ];
    expect(zeigerBei(punkte, 40, 99999)).toEqual({ x: 9, y: 9 });
    /* Ohne Startversatz beginnt die Bahn bei 0 — davor gibt es sie nicht. */
    expect(zeigerBei(punkte, 40, -500)).toBeNull();
  });
});

describe('anderes Fenster beim Abspielen', () => {
  const aufnahme = { breite: 1440, hoehe: 900 };

  it('rechnet den Zeiger auf die neue Größe um', () => {
    expect(skaliere({ x: 720, y: 450 }, aufnahme, { breite: 720, hoehe: 450 })).toEqual({ x: 360, y: 225 });
  });

  it('lässt ihn bei gleicher Größe genau liegen', () => {
    expect(skaliere({ x: 123, y: 456 }, aufnahme, aufnahme)).toEqual({ x: 123, y: 456 });
  });

  it('erträgt eine Aufnahme ohne Maße statt durch null zu teilen', () => {
    expect(skaliere({ x: 5, y: 5 }, { breite: 0, hoehe: 0 }, aufnahme)).toEqual({ x: 5, y: 5 });
  });

  it('meldet erst ab zehn Prozent Abweichung', () => {
    expect(fensterWeichtAb(aufnahme, { breite: 1400, hoehe: 880 })).toBe(false);
    expect(fensterWeichtAb(aufnahme, { breite: 1000, hoehe: 900 })).toBe(true);
  });
});

describe('Einblendungen', () => {
  const medien: Medienmarke[] = [
    { abMs: 1000, bisMs: 5000, datei: 'a.png', art: 'voll' },
    { abMs: 3000, bisMs: 4000, datei: 'b.png', art: 'ecke' },
  ];

  it('übergeht Bilder ohne Zeiten — die warten nur auf ihren Auftritt', () => {
    const wartend: Medienmarke[] = [
      { datei: 'c.png', art: 'voll' },
      { abMs: 100, datei: 'd.png', art: 'voll' }, // eingeblendet, noch nicht beendet
    ];
    expect(medienBei(wartend, 0)).toBeUndefined();
    expect(medienBei(wartend, 200)).toBeUndefined();
  });

  it('zeigt nichts vor der ersten und nach der letzten Marke', () => {
    expect(medienBei(medien, 500)).toBeUndefined();
    expect(medienBei(medien, 9000)).toBeUndefined();
  });

  it('zeigt die laufende Einblendung', () => {
    expect(medienBei(medien, 2000)?.datei).toBe('a.png');
  });

  it('legt bei Überschneidung die zuletzt begonnene obenauf', () => {
    expect(medienBei(medien, 3500)?.datei).toBe('b.png');
    expect(medienBei(medien, 4500)?.datei).toBe('a.png');
  });
});

describe('gesäter Zufall', () => {
  afterEach(() => baueAus());

  it('liefert zu gleichem Samen dieselbe Folge', () => {
    const a = mulberry32(4711);
    const b = mulberry32(4711);
    const folgeA = [a(), a(), a()];
    expect(folgeA).toEqual([b(), b(), b()]);
    expect(folgeA.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('liefert zu anderem Samen eine andere Folge', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('macht Math.random für die Dauer der Wiedergabe wiederholbar', () => {
    baueEin(99);
    const erst = [Math.random(), Math.random()];
    baueEin(99);
    expect([Math.random(), Math.random()]).toEqual(erst);
  });

  it('gibt das echte Math.random wieder her', () => {
    const echt = Math.random;
    baueEin(1);
    expect(Math.random).not.toBe(echt);
    expect(istEingebaut()).toBe(true);
    baueAus();
    expect(Math.random).toBe(echt);
    expect(istEingebaut()).toBe(false);
  });

  it('gibt es auch nach mehrfachem Einbauen wieder her', () => {
    const echt = Math.random;
    baueEin(1);
    baueEin(2);
    baueAus();
    expect(Math.random).toBe(echt);
  });
});
