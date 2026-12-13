/*
 * Der Ton-Singleton (kern/tonSpieler.ts) — reine Zustandslogik ohne React.
 * play()/pause() sind in jsdom nicht implementiert, darum gemockt.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  _tonAudioFuerTests,
  tonAbo,
  tonBeiEnde,
  tonBetreteStation,
  tonMerkeKettensprung,
  tonSetzeAllesAbspielen,
  tonSnapshot,
  tonSpiele,
} from '@platform/kern/tonSpieler';

const A = { quelle: 'a.mp3', titel: 'A' };
const B = { quelle: 'b.mp3', titel: 'B' };

function feuereEnded(): void {
  _tonAudioFuerTests()?.dispatchEvent(new Event('ended'));
}

beforeEach(() => {
  window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  window.HTMLMediaElement.prototype.pause = vi.fn();
  tonBetreteStation([]);
  tonSetzeAllesAbspielen(false);
});

describe('tonBetreteStation', () => {
  it('wählt den ersten Eintrag vor, ohne zu spielen', () => {
    tonBetreteStation([A, B]);
    const s = tonSnapshot();
    expect(s.index).toBe(0);
    expect(s.spielend).toBe(false);
    expect(s.eintraege).toEqual([A, B]);
  });

  it('mit leerer Liste: kein Eintrag gewählt', () => {
    tonBetreteStation([]);
    expect(tonSnapshot().index).toBeNull();
  });

  it('nach tonMerkeKettensprung: spielt sofort Eintrag 0', () => {
    tonMerkeKettensprung();
    tonBetreteStation([A, B]);
    expect(tonSnapshot().index).toBe(0);
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });

  it('der Kettensprung-Zustand wird nach einem Aufruf verbraucht', () => {
    tonMerkeKettensprung();
    tonBetreteStation([A]);
    vi.mocked(window.HTMLMediaElement.prototype.play).mockClear();
    tonBetreteStation([B]);
    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });
});

describe('tonSpiele', () => {
  beforeEach(() => tonBetreteStation([A, B]));

  it('spielt den gewählten Eintrag ab und meldet ihn als aktiv', () => {
    tonSpiele(1);
    expect(tonSnapshot().index).toBe(1);
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });

  it('ein zweiter Klick auf denselben Eintrag spielt ihn erneut von vorn', () => {
    tonSpiele(0);
    vi.mocked(window.HTMLMediaElement.prototype.play).mockClear();
    tonSpiele(0);
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    expect(tonSnapshot().position).toBe(0);
  });
});

describe('Abo', () => {
  it('benachrichtigt bei jeder Zustandsänderung', () => {
    const fn = vi.fn();
    const abbestellen = tonAbo(fn);
    tonBetreteStation([A]);
    expect(fn).toHaveBeenCalled();
    abbestellen();
    fn.mockClear();
    tonBetreteStation([B]);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('tonBeiEnde', () => {
  beforeEach(() => tonBetreteStation([A, B]));

  it('wird beim "ended"-Ereignis der Audiodatei aufgerufen', () => {
    const fn = vi.fn();
    tonBeiEnde(fn);
    tonSpiele(0);
    feuereEnded();
    expect(fn).toHaveBeenCalled();
  });
});
