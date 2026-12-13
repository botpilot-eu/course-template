/* Der Block-Renderer: alle vier Typen, wenn:-Gating, lauter Fehlschlag bei unbekanntem custom. */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { BlockListe } from '@platform/bloecke/BlockRenderer';
import { findeCustomBlock } from '@platform/bloecke/blockRegistry';
import { StationProvider, type StationApi } from '@platform/zustand/StationContext';
import type { Block, Tab } from '@platform/inhalt/schema';

/* Konfiguration, Fixture-Content und ein Custom-Baustein — dasselbe, was
 * eine App in ihrem Einstieg tut. */
import '../fixture/aufbau';

const tab: Tab = {
  name: 't',
  opt: false,
  band: { ueberschrift: 'x' },
  auftraege: [{ text: 'x', signal: 's' }],
  werk: { links: [], rechts: [], voll: [] },
};

function api(erledigt: boolean): StationApi {
  return {
    tab,
    signale: new Set(),
    erledigt,
    gruendlich: true,
    melde: () => {},
    widerrufe: () => {},
    schalteSelbst: () => {},
    weiter: () => {},
    aufZiel: () => {},
  };
}

function zeichne(bloecke: Block[], erledigt = false) {
  return render(
    <StationProvider api={api(erledigt)}>
      <BlockListe bloecke={bloecke} uebungsDir="A-wortvorhersager" />
    </StationProvider>
  );
}

describe('BlockListe', () => {
  it('rendert md, merk und weiter', () => {
    const { container, getByText } = zeichne([
      { md: 'Ein **fetter** Absatz.' },
      { merk: { art: 'kern', text: 'Merken!' } },
      { weiter: { text: 'Weiter!' } },
    ]);
    expect(container.querySelector('strong')?.textContent).toBe('fetter');
    expect(container.querySelector('.merk[data-art="kern"]')).toBeTruthy();
    expect(getByText('Weiter!').className).toContain('knopf');
  });

  it('versteckt wenn:erledigt-Bausteine bis zur Erledigung', () => {
    const bloecke: Block[] = [{ merk: { art: 'kern', text: 'Zahltag' }, wenn: 'erledigt' }];
    const vorher = zeichne(bloecke, false);
    expect(vorher.container.querySelector('.merk')).toBeNull();
    const nachher = zeichne(bloecke, true);
    expect(nachher.container.querySelector('.merk')).toBeTruthy();
  });

  it('rendert bild mit alt-Text und optionaler Bildunterschrift', () => {
    const { container, getByAltText } = zeichne([{ bild: { quelle: 'x.png', alt: 'Ein Bild', bu: 'Die Unterschrift' } }]);
    const img = getByAltText('Ein Bild') as HTMLImageElement;
    expect(img.src).toContain('x.png');
    expect(container.querySelector('figcaption')?.textContent).toBe('Die Unterschrift');
  });

  it('rendert ton als Icon mit Titel — abgespielt wird in der TonLeiste der Station (Werk.tsx), nicht hier', () => {
    const { container } = zeichne([{ ton: { quelle: 'x.mp3', titel: 'Ein Ton', dauer: '0:12' } }]);
    expect(container.querySelector('.ton-stelle-titel')?.textContent).toContain('Ein Ton');
    expect(container.querySelector('.ton-stelle-dauer')?.textContent).toContain('0:12');
    expect(container.querySelector('.ton-icon')).toBeTruthy();
    expect(container.querySelector('audio')).toBeNull();
  });

  it('schlägt bei unbekanntem custom-Baustein laut fehl und nennt die bekannten', () => {
    expect(() => findeCustomBlock('beispiel', 'gibts/nicht')).toThrow(/Bekannt: .*probe\/regler/);
    expect(() => findeCustomBlock('X-unbekannt', 'x')).toThrow(/kein custom\/X-unbekannt/);
  });

  it('löst registrierte custom-Bausteine auf', () => {
    expect(typeof findeCustomBlock('beispiel', 'probe/regler')).toBe('function');
  });
});
