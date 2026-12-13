/*
 * Trägt der Fixture-Baum die Plattform? Wenn dieser Test fällt, fehlt ein
 * Textschlüssel oder der Loader nimmt den Baum nicht an — beides Fehler im
 * Vertrag zwischen Plattform und App, nicht in einer Übung.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '../fixture/aufbau';
import { inhalt } from '@platform/inhalt/lade';
import { UebungsSeite } from '@platform/seiten/UebungsSeite';
import { Uebersicht } from '@platform/seiten/Uebersicht';

window.scrollTo = () => {};

describe('Fixture-Baum', () => {
  it('lädt die Beispielübung mit beiden Stationen', () => {
    expect(Object.keys(inhalt.uebungen)).toEqual(['X', 'Y']);
    expect(inhalt.uebungen.X.stationen).toHaveLength(2);
    expect(inhalt.uebungen.X.sortierbrett?.karten).toHaveLength(4);
    /* datei:-Referenz aufgelöst */
    expect(inhalt.uebungen.X.tabs['01-erste-station'].band.einleitung).toContain('Einleitungsabsatz');
  });

  it('rendert die Übersicht', () => {
    render(<Uebersicht />);
    expect(screen.getByText('Die Beispielübung')).toBeTruthy();
  });

  it('rendert die Übungsseite samt Custom-Baustein', () => {
    render(<UebungsSeite uebung={inhalt.uebungen.X} uebungsDir="beispiel" />);
    expect(screen.getByRole('heading', { name: 'Die erste Station' })).toBeTruthy();
    expect(document.querySelector('input[type=range]')).toBeTruthy();
  });
});
