/* Freischalt-Logik: Gründlich sperrt, Schnellweg öffnet, geplant blockiert nie. */
import { describe, expect, it } from 'vitest';
import {
  auftragErfuellt,
  auftragsSignal,
  maxErreichbar,
  tabErledigt,
  tabFrei,
} from '@platform/zustand/fortschritt';
import type { StationEintrag, Tab } from '@platform/inhalt/schema';

const tab = (auftraege: Tab['auftraege']): Tab => ({
  name: 't',
  opt: false,
  band: { ueberschrift: 'x' },
  auftraege,
  werk: { links: [], rechts: [], voll: [] },
});

describe('Aufträge', () => {
  it('Auto-Auftrag hört auf sein Signal, Selbst-Auftrag auf selbst-<n>', () => {
    const a = { text: 'x', signal: 'getan' };
    const s = { text: 'y', selbst: true };
    expect(auftragsSignal(a, 0)).toBe('getan');
    expect(auftragsSignal(s, 1)).toBe('selbst-2');
    expect(auftragErfuellt(a, 0, new Set(['getan']))).toBe(true);
    expect(auftragErfuellt(s, 1, new Set(['getan']))).toBe(false);
  });

  it('tabErledigt erst, wenn alle Aufträge erfüllt sind', () => {
    const t = tab([
      { text: 'a', signal: 's1' },
      { text: 'b', signal: 's2' },
    ]);
    expect(tabErledigt(t, new Set(['s1']))).toBe(false);
    expect(tabErledigt(t, new Set(['s1', 's2']))).toBe(true);
  });
});

describe('maxErreichbar', () => {
  const stationen: StationEintrag[] = [
    { nr: 1, geplant: 'Eins' },
    { nr: 2, geplant: 'Zwei' },
    { nr: 3, dir: '03-drei' },
    { nr: 4, geplant: 'Vier' },
  ];

  it('geplant-Stationen blockieren den Weg nicht', () => {
    expect(maxErreichbar(stationen, () => false)).toBe(3);
  });

  it('nach Erledigung geht es weiter', () => {
    expect(maxErreichbar(stationen, () => true)).toBe(4);
  });
});

describe('tabFrei', () => {
  it('Gründlich sperrt hinter maxErreichbar, Schnellweg öffnet alles', () => {
    expect(tabFrei(5, true, 3, new Set())).toBe(false);
    expect(tabFrei(3, true, 3, new Set())).toBe(true);
    expect(tabFrei(5, false, 3, new Set())).toBe(true);
  });

  it('Direkteinstieg-Sprünge schalten einzeln frei', () => {
    expect(tabFrei(6, true, 1, new Set([6]))).toBe(true);
  });

  it('Freies Labor bleibt im Gründlich-Modus offen', () => {
    expect(tabFrei(6, true, 1, new Set(), true)).toBe(true);
    expect(tabFrei(6, true, 1, new Set(), false)).toBe(false);
  });
});
