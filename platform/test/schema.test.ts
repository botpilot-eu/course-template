/* Validierung der Content-DSL: gültige Formen passieren, jede Fehlerklasse wirft sprechend. */
import { describe, expect, it } from 'vitest';
import { pruefeBlock, pruefeTab, pruefeUebung } from '@platform/inhalt/schema';

const gueltigerTab = {
  name: 'Testtab',
  band: { ueberschrift: 'Hallo', einleitung: 'einleitung.md' },
  auftraege: [
    { text: 'mach was', signal: 'getan' },
    { text: 'hak selbst ab', selbst: 'ja' },
  ],
  werk: {
    links: [{ md: 'Ein *Absatz*.' }],
    rechts: [
      { merk: { art: 'kern', text: 'Merken!' }, wenn: 'erledigt' },
      { weiter: 'Weiter!', wenn: 'erledigt' },
      { custom: 'x/y', params: { a: 1 } },
    ],
  },
};

describe('pruefeTab', () => {
  it('akzeptiert einen gültigen Tab', () => {
    const tab = pruefeTab('t/tab.yaml', gueltigerTab);
    expect(tab.name).toBe('Testtab');
    expect(tab.opt).toBe(false);
    expect(tab.auftraege[1].selbst).toBe(true);
    expect(tab.werk.rechts).toHaveLength(3);
  });

  it('wirft bei fehlendem Pflichtfeld', () => {
    expect(() => pruefeTab('t', { ...gueltigerTab, name: undefined })).toThrow(/Pflichtfeld "name"/);
  });

  it('wirft bei mehr als drei Aufträgen', () => {
    const a = { text: 'x', selbst: 'ja' };
    expect(() => pruefeTab('t', { ...gueltigerTab, auftraege: [a, a, a, a] })).toThrow(/höchstens drei/);
  });

  it('wirft, wenn ein Auftrag weder signal noch selbst hat', () => {
    expect(() => pruefeTab('t', { ...gueltigerTab, auftraege: [{ text: 'x' }] })).toThrow(/entweder "signal:"/);
  });

  it('wirft bei ja/nein-Feldern mit anderem Wert', () => {
    expect(() => pruefeTab('t', { ...gueltigerTab, opt: 'vielleicht' })).toThrow(/"ja" oder "nein"/);
  });
});

describe('pruefeBlock', () => {
  it('wirft bei unbekanntem Blocktyp', () => {
    expect(() => pruefeBlock('t', { tabelle: 'x' })).toThrow(/genau einen der Typen/);
  });

  it('wirft bei zwei Blocktypen gleichzeitig', () => {
    expect(() => pruefeBlock('t', { md: 'x', weiter: 'y' })).toThrow(/genau einen der Typen/);
  });

  it('wirft bei unbekannter Merk-Art', () => {
    expect(() => pruefeBlock('t', { merk: { art: 'wichtig', text: 'x' } })).toThrow(/Merk-Art "wichtig"/);
  });

  it('wirft bei unbekanntem wenn:-Wert', () => {
    expect(() => pruefeBlock('t', { md: 'x', wenn: 'immer' })).toThrow(/kennt nur den Wert "erledigt"/);
  });
});

describe('pruefeBlock — bild', () => {
  it('akzeptiert einen gültigen Bild-Baustein', () => {
    const b = pruefeBlock('t', { bild: { quelle: 'medien/x.png', alt: 'Ein Bild' } });
    expect(b).toEqual({ bild: { quelle: 'medien/x.png', alt: 'Ein Bild', bu: undefined }, wenn: undefined });
  });

  it('akzeptiert eine optionale Bildunterschrift', () => {
    const b = pruefeBlock('t', { bild: { quelle: 'x.png', alt: 'Alt', bu: 'Unterschrift' } });
    expect('bild' in b && b.bild.bu).toBe('Unterschrift');
  });

  it('wirft, wenn "alt:" fehlt', () => {
    expect(() => pruefeBlock('t', { bild: { quelle: 'x.png' } })).toThrow(/Pflichtfeld "alt"/);
  });

  it('wirft, wenn "quelle:" fehlt', () => {
    expect(() => pruefeBlock('t', { bild: { alt: 'Alt' } })).toThrow(/Pflichtfeld "quelle"/);
  });
});

describe('pruefeBlock — ton', () => {
  it('akzeptiert einen gültigen Ton-Baustein', () => {
    const b = pruefeBlock('t', { ton: { quelle: 'medien/x.mp3', titel: 'Ein Ton' } });
    expect(b).toEqual({ ton: { quelle: 'medien/x.mp3', titel: 'Ein Ton', dauer: undefined }, wenn: undefined });
  });

  it('akzeptiert eine optionale Dauer', () => {
    const b = pruefeBlock('t', { ton: { quelle: 'x.mp3', titel: 'Titel', dauer: '0:12' } });
    expect('ton' in b && b.ton.dauer).toBe('0:12');
  });

  it('wirft, wenn "titel:" fehlt', () => {
    expect(() => pruefeBlock('t', { ton: { quelle: 'x.mp3' } })).toThrow(/Pflichtfeld "titel"/);
  });

  it('wirft bei bild und ton gleichzeitig', () => {
    expect(() => pruefeBlock('t', { bild: { quelle: 'x', alt: 'y' }, ton: { quelle: 'x', titel: 'y' } })).toThrow(
      /genau einen der Typen/
    );
  });
});

describe('pruefeUebung', () => {
  const gueltig = {
    id: 'X',
    slug: 'test',
    typzeile: 'Teil 0',
    titel: 'Test',
    untertitel: 'Untertitel',
    leitfarbe: 'licht',
    stationen: [
      { nr: 1, dir: '01-eins' },
      { nr: 2, geplant: 'Zwei' },
    ],
  };

  it('akzeptiert eine gültige Übung', () => {
    const u = pruefeUebung('u', gueltig);
    expect(u.stationen).toHaveLength(2);
    expect(u.direkteinstieg).toEqual([]);
    expect(u.kapitel).toEqual([]);
  });

  it('wirft, wenn eine Station dir und geplant zugleich hat', () => {
    expect(() =>
      pruefeUebung('u', { ...gueltig, stationen: [{ nr: 1, dir: 'x', geplant: 'y' }] })
    ).toThrow(/entweder "dir:"/);
  });

  it('wirft bei doppelten Stationsnummern', () => {
    expect(() =>
      pruefeUebung('u', { ...gueltig, stationen: [{ nr: 1, geplant: 'a' }, { nr: 1, geplant: 'b' }] })
    ).toThrow(/eindeutig/);
  });

  describe('kapitel', () => {
    const mitKapitel = {
      ...gueltig,
      kapitel: [{ nr: 'I', titel: 'Erstes Kapitel', text: 'kapitel-I.md' }],
      stationen: [
        { nr: 1, dir: '01-eins', kapitel: 'I' },
        { nr: 2, dir: '02-zwei', kapitel: 'I' },
        { nr: 3, dir: '03-drei' },
      ],
    };

    it('akzeptiert eine gültige Kapitelliste', () => {
      const u = pruefeUebung('u', mitKapitel);
      expect(u.kapitel).toEqual([{ nr: 'I', titel: 'Erstes Kapitel', textDatei: 'kapitel-I.md' }]);
    });

    it('wirft bei unbekannter Kapitel-Referenz', () => {
      expect(() =>
        pruefeUebung('u', { ...mitKapitel, stationen: [{ nr: 1, dir: '01-eins', kapitel: 'II' }] })
      ).toThrow(/kapitel: II.*nicht deklariert/s);
    });

    it('wirft bei doppelten Kapitelnummern', () => {
      expect(() =>
        pruefeUebung('u', {
          ...mitKapitel,
          kapitel: [
            { nr: 'I', titel: 'Eins', text: 'a.md' },
            { nr: 'I', titel: 'Nochmal eins', text: 'b.md' },
          ],
        })
      ).toThrow(/Kapitelnummern müssen eindeutig sein/);
    });

    it('wirft bei einem Kapitel ohne Station', () => {
      expect(() =>
        pruefeUebung('u', {
          ...mitKapitel,
          kapitel: [
            { nr: 'I', titel: 'Eins', text: 'a.md' },
            { nr: 'II', titel: 'Zwei', text: 'b.md' },
          ],
        })
      ).toThrow(/Kapitel ohne Station/);
    });

    it('wirft, wenn ein Kapitel unterbrochen wird', () => {
      expect(() =>
        pruefeUebung('u', {
          ...mitKapitel,
          kapitel: [
            { nr: 'I', titel: 'Eins', text: 'a.md' },
            { nr: 'II', titel: 'Zwei', text: 'b.md' },
          ],
          stationen: [
            { nr: 1, dir: '01-eins', kapitel: 'I' },
            { nr: 2, dir: '02-zwei', kapitel: 'II' },
            { nr: 3, dir: '03-drei', kapitel: 'I' },
          ],
        })
      ).toThrow(/ist unterbrochen/);
    });

    it('wirft, wenn eine kapitellose Station nicht am Ende steht', () => {
      expect(() =>
        pruefeUebung('u', {
          ...mitKapitel,
          stationen: [
            { nr: 1, dir: '01-eins', kapitel: 'I' },
            { nr: 2, geplant: 'ohne Kapitel' },
            { nr: 3, dir: '03-drei', kapitel: 'I' },
          ],
        })
      ).toThrow(/dürfen nur am Ende stehen/);
    });

    it('wirft, wenn "kapitel:" nicht in Stationsreihenfolge steht', () => {
      expect(() =>
        pruefeUebung('u', {
          ...mitKapitel,
          kapitel: [
            { nr: 'II', titel: 'Zwei', text: 'b.md' },
            { nr: 'I', titel: 'Eins', text: 'a.md' },
          ],
          stationen: [
            { nr: 1, dir: '01-eins', kapitel: 'I' },
            { nr: 2, dir: '02-zwei', kapitel: 'II' },
          ],
        })
      ).toThrow(/muss in der Reihenfolge der Stationen stehen/);
    });
  });
});
