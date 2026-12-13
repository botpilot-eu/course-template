/*
 * Zusammenspiel Werk.tsx + TonLeiste.tsx + bloecke/Ton.tsx: eine Station mit
 * mehreren ton:-Bausteinen bekommt genau eine Leiste, die Icons spielen über
 * sie ab, "Alles abspielen" läuft innerhalb der Station weiter und ruft am
 * Ende naechsterSchritt (Gründlich/Schnellweg entscheidet UebungsSeite.tsx,
 * hier nur als Prop simuliert).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import '../fixture/aufbau';
import { Werk } from '@platform/rahmen/Werk';
import { StationProvider, type StationApi } from '@platform/zustand/StationContext';
import { _tonAudioFuerTests, tonBetreteStation, tonSetzeAllesAbspielen } from '@platform/kern/tonSpieler';
import type { Tab } from '@platform/inhalt/schema';

function tab(namen: string[]): Tab {
  return {
    name: 't',
    opt: false,
    band: { ueberschrift: 'x' },
    auftraege: [],
    werk: {
      links: [],
      rechts: [],
      voll: namen.map((titel) => ({ ton: { quelle: `${titel}.mp3`, titel } })),
    },
  };
}

function api(t: Tab): StationApi {
  return {
    tab: t,
    signale: new Set(),
    erledigt: true,
    gruendlich: true,
    melde: () => {},
    widerrufe: () => {},
    schalteSelbst: () => {},
    weiter: () => {},
    aufZiel: () => {},
  };
}

function zeichne(t: Tab, naechsterSchritt?: () => void) {
  return render(
    <StationProvider api={api(t)}>
      <Werk tab={t} uebungsDir="beispiel" naechsterSchritt={naechsterSchritt} />
    </StationProvider>
  );
}

beforeEach(() => {
  window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  window.HTMLMediaElement.prototype.pause = vi.fn();
  window.Element.prototype.scrollIntoView = vi.fn(); // jsdom kennt es nicht
  tonBetreteStation([]);
  tonSetzeAllesAbspielen(false);
});

afterEach(cleanup);

describe('Werk mit Tonspuren', () => {
  it('zeigt eine Leiste und je Ton-Baustein ein Icon', () => {
    const { container } = zeichne(tab(['Eins', 'Zwei']));
    expect(container.querySelectorAll('.ton-leiste')).toHaveLength(1);
    expect(container.querySelectorAll('.ton-icon')).toHaveLength(2);
    expect(container.querySelector('.ton-leiste-titel')?.textContent).toBe('Eins');
  });

  it('keine Leiste ohne Ton-Bausteine', () => {
    const { container } = zeichne(tab([]));
    expect(container.querySelector('.ton-leiste')).toBeNull();
  });

  it('Klick auf ein Icon spielt es ab und markiert es als aktiv', () => {
    const { container, getByLabelText } = zeichne(tab(['Eins', 'Zwei']));
    fireEvent.click(getByLabelText('Zwei abspielen'));
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(container.querySelectorAll('.ton-stelle')[1].getAttribute('data-an')).toBe('ja');
    expect(container.querySelector('.ton-leiste-titel')?.textContent).toBe('Zwei');
  });

  it('"Alles abspielen" spielt nach "ended" den nächsten Eintrag der Station', () => {
    const { container, getByLabelText } = zeichne(tab(['Eins', 'Zwei']));
    fireEvent.click(getByLabelText('Alles abspielen'));
    fireEvent.click(getByLabelText('Eins abspielen'));
    act(() => { _tonAudioFuerTests()?.dispatchEvent(new Event('ended')); });
    expect(container.querySelectorAll('.ton-stelle')[1].getAttribute('data-an')).toBe('ja');
    expect(container.querySelector('.ton-leiste-titel')?.textContent).toBe('Zwei');
  });

  it('am Ende der Station ohne naechsterSchritt bleibt es stehen', () => {
    const { getByLabelText } = zeichne(tab(['Eins']));
    fireEvent.click(getByLabelText('Alles abspielen'));
    fireEvent.click(getByLabelText('Eins abspielen'));
    vi.mocked(window.HTMLMediaElement.prototype.play).mockClear();
    act(() => { _tonAudioFuerTests()?.dispatchEvent(new Event('ended')); });
    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it('am Ende der Station mit naechsterSchritt wird dieser gerufen', () => {
    const naechsterSchritt = vi.fn();
    const { getByLabelText } = zeichne(tab(['Eins']), naechsterSchritt);
    fireEvent.click(getByLabelText('Alles abspielen'));
    fireEvent.click(getByLabelText('Eins abspielen'));
    act(() => { _tonAudioFuerTests()?.dispatchEvent(new Event('ended')); });
    expect(naechsterSchritt).toHaveBeenCalledTimes(1);
  });

  it('ohne "Alles abspielen" bleibt es nach einem Ton stehen, auch mit naechsterSchritt', () => {
    const naechsterSchritt = vi.fn();
    const { getByLabelText } = zeichne(tab(['Eins']), naechsterSchritt);
    fireEvent.click(getByLabelText('Eins abspielen'));
    act(() => { _tonAudioFuerTests()?.dispatchEvent(new Event('ended')); });
    expect(naechsterSchritt).not.toHaveBeenCalled();
  });

  it('eine neue Station (neues tab-Objekt) wählt ihren ersten Ton vor, ohne zu spielen', () => {
    const erste = tab(['Eins', 'Zwei']);
    const { rerender, getByLabelText, container } = render(
      <StationProvider api={api(erste)}>
        <Werk tab={erste} uebungsDir="beispiel" />
      </StationProvider>
    );
    fireEvent.click(getByLabelText('Zwei abspielen'));
    vi.mocked(window.HTMLMediaElement.prototype.play).mockClear();

    const zweite = tab(['Drei']);
    rerender(
      <StationProvider api={api(zweite)}>
        <Werk tab={zweite} uebungsDir="beispiel" />
      </StationProvider>
    );
    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(container.querySelector('.ton-leiste-titel')?.textContent).toBe('Drei');
  });
});
