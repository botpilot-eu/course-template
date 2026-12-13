/*
 * tourSchritte() lässt Schritte weg, deren Selektoren im DOM nicht auflösen
 * — nötig für Wirte wie den SCORM-Overlay, die die Rahmen-Selektoren
 * (.reiterwerk, .wegwahl, …) nicht kennen. In der Übungsplattform selbst
 * ändert das nichts, weil dort jeder Rahmen-Schritt ein reales Ziel hat.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { tourSchritte } from '../src/tour';
import { leereWerkzeuge, registriereWerkzeug } from '../src/werkzeuge/registry';

describe('tourSchritte()', () => {
  afterEach(() => {
    leereWerkzeuge();
    document.body.innerHTML = '';
  });

  it('lässt einen Werkzeug-Schritt ohne Ziel im DOM weg', () => {
    registriereWerkzeug({
      id: 'nirgendwo',
      rang: 99,
      tourSchritte: [{ id: 'nirgendwo', selektoren: ['.gibt-es-nicht'] }],
    });

    const schritte = tourSchritte();
    expect(schritte.some((s) => s.id === 'nirgendwo')).toBe(false);
  });

  it('behält einen Werkzeug-Schritt, sobald einer seiner Selektoren-Kandidaten auflöst', () => {
    document.body.innerHTML = '<button class="mein-knopf"></button>';
    registriereWerkzeug({
      id: 'meins',
      rang: 99,
      tourSchritte: [{ id: 'meins', selektoren: ['.gibt-es-nicht', '.mein-knopf'] }],
    });

    const schritte = tourSchritte();
    expect(schritte.some((s) => s.id === 'meins')).toBe(true);
  });

  it('lässt in der Übungsplattform selbst keinen Rahmen-Schritt weg, wenn ihr DOM vorhanden ist', () => {
    document.body.innerHTML = `
      <div class="typ"></div>
      <div class="reiterwerk"></div>
      <div class="wegwahl"></div>
      <div class="auftrag"></div>
      <div class="direkt-oben"><div class="reihe"><button class="knopf"></button></div></div>
    `;
    const schritte = tourSchritte();
    const rahmenIds = ['uebungen', 'tabs', 'farben', 'aufgaben', 'fortschritt', 'schnellweg', 'bausteine'];
    for (const id of rahmenIds) {
      expect(schritte.some((s) => s.id === id), `Schritt "${id}" fehlt`).toBe(true);
    }
  });
});
