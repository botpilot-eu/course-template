/*
 * Kettensprung über die Übungsgrenze hinweg: endet bei "Alles abspielen" der
 * letzte Ton der letzten Station und es gibt eine nächste Übung, springt die
 * Plattform dorthin — und die neue Seite übernimmt den Schnellweg der
 * herkunfts-Übung, damit die Kette nicht nach deren erster Station abreißt
 * (siehe nimmKetteSchnellweg() in kern/navigiere.ts). Der Merker ist ein
 * Einweg: jeder andere Mount startet gründlich.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import '../fixture/aufbau';
import { inhalt } from '@platform/inhalt/lade';
import { UebungsSeite } from '@platform/seiten/UebungsSeite';
import {
  merkeKetteSchnellweg,
  nimmKetteSchnellweg,
} from '@platform/kern/navigiere';
import { _tonAudioFuerTests, tonBetreteStation, tonSetzeAllesAbspielen } from '@platform/kern/tonSpieler';

window.scrollTo = () => {};

function aktiverWeg(): string | null {
  return document.querySelector('.wegwahl button[aria-pressed="true"]')?.textContent ?? null;
}

beforeEach(() => {
  window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  window.HTMLMediaElement.prototype.pause = vi.fn();
  window.Element.prototype.scrollIntoView = vi.fn(); // jsdom kennt es nicht
  tonBetreteStation([]);
  tonSetzeAllesAbspielen(false);
  window.location.hash = '';
});

afterEach(cleanup);

describe('Kettensprung-Schnellweg-Merker', () => {
  it('Merker ist ein Einweg: gesetzt einmal ja, danach wieder aus', () => {
    expect(nimmKetteSchnellweg()).toBe(false);
    merkeKetteSchnellweg();
    expect(nimmKetteSchnellweg()).toBe(true);
    expect(nimmKetteSchnellweg()).toBe(false);
  });

  it('ohne Merker startet eine Übungsseite gründlich', () => {
    render(<UebungsSeite uebung={inhalt.uebungen.X} uebungsDir="beispiel" />);
    expect(aktiverWeg()).toBe('Gründlich');
  });

  it('mit Merker startet eine Übungsseite im Schnellweg', () => {
    merkeKetteSchnellweg();
    render(<UebungsSeite uebung={inhalt.uebungen.X} uebungsDir="beispiel" />);
    expect(aktiverWeg()).toBe('Schnellweg');
    expect(nimmKetteSchnellweg()).toBe(false); // verbraucht
  });

  it('der Sprung selbst setzt den Merker: letzte Station, letzter Ton, "Alles abspielen"', () => {
    const erste = render(
      <UebungsSeite uebung={inhalt.uebungen.X} uebungsDir="beispiel" startNr={2} />
    );
    fireEvent.click(erste.getByLabelText('Schnellweg'));
    fireEvent.click(erste.getByLabelText('Alles abspielen'));
    fireEvent.click(erste.getByLabelText('Ein Beispielton abspielen'));
    act(() => { _tonAudioFuerTests()?.dispatchEvent(new Event('ended')); });
    expect(window.location.hash).toBe('#/Y');
    erste.unmount();

    /* Die angekommene Seite übernimmt den Schnellweg. */
    render(<UebungsSeite uebung={inhalt.uebungen.Y} uebungsDir="zweit" />);
    expect(aktiverWeg()).toBe('Schnellweg');
  });

  it('ohne Schnellweg bleibt der Sprung aus und der Merker aus', () => {
    const { getByLabelText, unmount } = render(
      <UebungsSeite uebung={inhalt.uebungen.X} uebungsDir="beispiel" startNr={2} />
    );
    fireEvent.click(getByLabelText('Alles abspielen'));
    fireEvent.click(getByLabelText('Ein Beispielton abspielen'));
    act(() => { _tonAudioFuerTests()?.dispatchEvent(new Event('ended')); });
    expect(window.location.hash).not.toBe('#/Y');
    unmount();
    expect(nimmKetteSchnellweg()).toBe(false);
  });
});
