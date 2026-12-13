/*
 * Sortierbrett in Runden ("runde:" in karten.yaml):
 * fünf Karten austeilen, Zwischenstand erst bei vollständiger Runde,
 * dann die nächsten fünf. Ohne "runde:" bleibt alles wie bisher.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Sortierbrett } from '@platform/rahmen/Sortierbrett';
import { t, tf } from '@platform/texte';
import type { Sortierbrett as Daten } from '@platform/inhalt/schema';

/* Konfiguration und Fixture-Content, wie eine App sie mitbringt. */
import '../fixture/aufbau';

const faecher = [
  { id: 'grund', titel: 'Grundprinzip', text: 'bleibt' },
  { id: 'besser', titel: 'Wird besser', text: 'wird gelöst' },
];

const daten = (runde?: number): Daten => ({
  intro: 'Sortiere.',
  faecher,
  runde,
  karten: Array.from({ length: 12 }, (_, i) => ({
    t: `Aussage ${i + 1}`,
    a: i % 2 === 0 ? 'grund' : 'besser',
    e: `Begründung ${i + 1}`,
  })),
});

const karten = (c: HTMLElement) => c.querySelectorAll('.karte').length;

/* Jede sichtbare Karte in ihr erstes Fach legen. */
function runedeAusfuellen(c: HTMLElement) {
  for (const karte of [...c.querySelectorAll('.karte')]) {
    const knopf = karte.querySelector('.kwahl button');
    if (knopf) fireEvent.click(knopf);
  }
}

describe('Sortierbrett · Runden', () => {
  beforeEach(cleanup);

  it('teilt ohne "runde:" alle Karten auf einmal aus', () => {
    const { container } = render(<Sortierbrett daten={daten()} zurueck={() => {}} />);
    expect(karten(container)).toBe(12);
    expect(container.querySelector('.rundezaehler')).toBeNull();
  });

  it('zeigt „Neu mischen" ohne Runden erst, wenn jede Karte zugeordnet ist', () => {
    const { container } = render(<Sortierbrett daten={daten()} zurueck={() => {}} />);
    expect(screen.queryByText(t('brett-mischen'))).toBeNull();

    const erste = container.querySelector('.karte .kwahl button')!;
    fireEvent.click(erste);
    expect(screen.queryByText(t('brett-mischen'))).toBeNull();

    runedeAusfuellen(container);
    expect(screen.getByText(t('brett-mischen'))).toBeTruthy();
  });

  it('teilt mit "runde: 5" fünf aus und zählt die Runden', () => {
    const { container } = render(<Sortierbrett daten={daten(5)} zurueck={() => {}} />);
    expect(karten(container)).toBe(5);
    expect(container.querySelector('.rundezaehler')?.textContent).toBe(tf('brett-runde', { nr: 1, n: 3 }));
  });

  it('zeigt den Zwischenstand erst bei vollständiger Runde und teilt dann weiter aus', () => {
    const { container } = render(<Sortierbrett daten={daten(5)} zurueck={() => {}} />);

    /* Vier von fünf gesetzt: noch kein Zwischenstand. */
    const vier = [...container.querySelectorAll('.karte')].slice(0, 4);
    for (const k of vier) fireEvent.click(k.querySelector('.kwahl button')!);
    expect(container.querySelector('.zwischenstand')).toBeNull();

    runedeAusfuellen(container);
    expect(container.querySelector('.zwischenstand')).not.toBeNull();

    fireEvent.click(screen.getByText(t('brett-naechste')));
    expect(karten(container)).toBe(5);
    expect(container.querySelector('.rundezaehler')?.textContent).toBe(tf('brett-runde', { nr: 2, n: 3 }));
    /* Die neue Runde ist ungesetzt — kein Zwischenstand aus der alten. */
    expect(container.querySelector('.zwischenstand')).toBeNull();
    expect(screen.queryByText(t('brett-mischen'))).toBeNull();
  });

  it('meldet in der letzten Runde das Gesamtergebnis statt des Weiter-Knopfs', () => {
    const { container } = render(<Sortierbrett daten={daten(5)} zurueck={() => {}} />);
    for (let r = 0; r < 2; r++) {
      runedeAusfuellen(container);
      fireEvent.click(screen.getByText(t('brett-naechste')));
    }
    /* Dritte Runde: der Rest, hier zwei Karten. */
    expect(karten(container)).toBe(2);
    runedeAusfuellen(container);
    expect(screen.queryByText(t('brett-naechste'))).toBeNull();
    /* Nur der Meldungsabsatz — daneben steht noch der Mischen-Knopf. */
    expect(container.querySelector('.zwischenstand p')?.textContent).toBe(
      tf('brett-fertig', { richtig: 6, n: 12 })
    );
    expect(screen.getAllByText(t('brett-mischen'))).toHaveLength(1);
  });
});
