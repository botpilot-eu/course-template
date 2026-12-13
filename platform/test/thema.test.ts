/*
 * Hell/Dunkel-Umschalter: Vorgabe aus der Konfiguration, gespeicherte Wahl
 * schlägt die Vorgabe, data-thema wird gesetzt, kein Abschnitt ohne
 * mehrere Themen.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { konfiguriere } from '@platform/konfig';
import {
  THEMA,
  THEMEN,
  istMehrThemenPaket,
  istThema,
  themaSpeicherSchluessel,
  uebernimmThemaKonfiguration,
  wechsleThema,
} from '@platform/thema';

describe('Thema — Vorgabe dunkel (Plattform-Standard)', () => {
  beforeEach(() => {
    localStorage.clear();
    konfiguriere({ themen: ['dunkel'], themaVorgabe: 'dunkel' });
    uebernimmThemaKonfiguration();
  });

  it('startet mit der Vorgabe und bietet keinen Umschalter an', () => {
    expect(THEMA).toBe('dunkel');
    expect(istMehrThemenPaket()).toBe(false);
    expect(THEMEN()).toEqual(['dunkel']);
  });
});

describe('Thema — App mit zwei Themen (z. B. uebung/makro)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-thema');
    konfiguriere({ themen: ['hell', 'dunkel'], themaVorgabe: 'hell' });
    uebernimmThemaKonfiguration();
  });

  it('startet mit der konfigurierten Vorgabe', () => {
    expect(THEMA).toBe('hell');
    expect(istMehrThemenPaket()).toBe(true);
    expect(istThema('hell')).toBe(true);
    expect(istThema('mittel')).toBe(false);
  });

  it('wechselt das Thema, setzt data-thema und merkt die Wahl', () => {
    wechsleThema('dunkel');
    expect(THEMA).toBe('dunkel');
    expect(document.documentElement.dataset.thema).toBe('dunkel');
    expect(localStorage.getItem(themaSpeicherSchluessel())).toBe('dunkel');
  });

  it('eine gespeicherte Wahl schlägt die Vorgabe beim nächsten Start', () => {
    localStorage.setItem(themaSpeicherSchluessel(), 'dunkel');
    uebernimmThemaKonfiguration();
    expect(THEMA).toBe('dunkel');
  });

  it('ignoriert einen ungültigen gespeicherten Wert und fällt auf die Vorgabe zurück', () => {
    localStorage.setItem(themaSpeicherSchluessel(), 'phantasie');
    uebernimmThemaKonfiguration();
    expect(THEMA).toBe('hell');
  });
});
