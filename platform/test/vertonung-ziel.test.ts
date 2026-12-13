/*
 * Element → Beschreibung → Element und der Ausgangszustand einer Szene.
 * Das ist die Stelle, an der eine Wiedergabe scheitert oder gelingt: findet
 * der Abspieler Wochen später denselben Knopf wieder, und steht die Station
 * vorher so da wie zu Aufnahmebeginn?
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { konfiguriere } from '@platform/konfig';
import { beschreibe, finde } from '@modul/vertonung/ziel';
import { leseUebungsSpeicher, schnappschuss, stelleHer } from '@modul/vertonung/zustand';

/* Der Speicherpräfix ist App-Konfiguration; dieser Test prüft, dass
 * zustand.ts genau die beiden Übungsfamilien darunter mitnimmt. */
konfiguriere({ speicherPraefix: 'modern-' });

window.scrollTo = () => {};

function baue(html: string): void {
  document.body.innerHTML = html;
}

describe('Ziel wiederfinden', () => {
  it('findet einen Knopf über seine data-spur-Marke', () => {
    baue('<div class="werk"><button data-spur="next" class="knopf stark">Weiter</button></div>');
    const knopf = document.querySelector('button')!;
    const angabe = beschreibe(knopf);
    expect(angabe.marke).toBe('next');
    expect(angabe.beschriftung).toBe('Weiter');
    expect(finde(angabe)).toBe(knopf);
  });

  it('findet einen Knopf ohne Marke über den CSS-Pfad', () => {
    baue('<div id="werk"><button class="knopf leise">Zurück</button></div>');
    const knopf = document.querySelector('button')!;
    const angabe = beschreibe(knopf);
    expect(angabe.marke).toBeUndefined();
    expect(angabe.ziel).toContain('button');
    expect(finde(angabe)).toBe(knopf);
  });

  it('escaped IDs mit Sonderzeichen, damit querySelector in Safari gültig bleibt', () => {
    baue('<div id="hello{world}"><button class="knopf">Weiter</button></div>');
    const knopf = document.querySelector('button')!;
    const angabe = beschreibe(knopf);
    expect(angabe.ziel).toContain('hello\\{world\\}');
    expect(finde(angabe)).toBe(knopf);
  });

  it('normalisiert auf das bedienbare Element, nicht auf das innere span', () => {
    baue('<button class="knopf" aria-label="Rad drehen"><span class="em">🎡</span></button>');
    const span = document.querySelector('span')!;
    expect(beschreibe(span).beschriftung).toBe('Rad drehen');
    expect(finde(beschreibe(span))).toBe(document.querySelector('button'));
  });

  it('findet den Knopf noch, wenn sich die CSS-Klasse geändert hat', () => {
    baue('<div id="werk"><button class="knopf alt">Glücksrad drehen</button></div>');
    const angabe = beschreibe(document.querySelector('button')!);

    /* Zwischen Aufnahme und Wiedergabe wurde die Klasse umbenannt — der Pfad
     * greift nicht mehr, die Beschriftung schon. */
    baue('<div id="werk"><button class="knopf neu">Glücksrad drehen</button></div>');
    expect(finde(angabe)).toBe(document.querySelector('button'));
  });

  it('klickt lieber nichts als das Falsche, wenn die Beschriftung mehrdeutig ist', () => {
    baue('<div id="a"><button class="alt">Weiter</button></div>');
    const angabe = beschreibe(document.querySelector('button')!);

    baue('<div id="a"><button class="neu">Weiter</button><button class="neu2">Weiter</button></div>');
    expect(finde(angabe)).toBeNull();
  });

  it('liefert null, wenn das Ziel verschwunden ist', () => {
    baue('<button data-spur="next">Weiter</button>');
    const angabe = beschreibe(document.querySelector('button')!);
    baue('<p>nichts</p>');
    expect(finde(angabe)).toBeNull();
  });

  it('erträgt eine Beschreibung ohne jede Angabe', () => {
    baue('<p>nichts</p>');
    expect(finde({})).toBeNull();
  });
});

describe('Ausgangszustand einer Szene', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
  });

  it('nimmt Fortschritt und Stationswerte mit', () => {
    localStorage.setItem('modern-fortschritt-A', '{"01-liste":["gesehen"]}');
    localStorage.setItem('modern-werte-A-01-liste', '{"temperatur":0.8}');
    expect(leseUebungsSpeicher()).toEqual({
      'modern-fortschritt-A': '{"01-liste":["gesehen"]}',
      'modern-werte-A-01-liste': '{"temperatur":0.8}',
    });
  });

  it('lässt die Vorlieben des Betrachters in Ruhe', () => {
    localStorage.setItem('modern-sprache', 'en');
    localStorage.setItem('modern-feedback-an', 'ja');
    localStorage.setItem('modern-vertonung-an', 'ja');
    localStorage.setItem('modern-hilfe-gesehen', 'ja');
    localStorage.setItem('modern-fortschritt-A', '{}');
    expect(Object.keys(leseUebungsSpeicher())).toEqual(['modern-fortschritt-A']);
  });

  it('stellt genau den aufgezeichneten Zustand wieder her', () => {
    localStorage.setItem('modern-fortschritt-A', '{"01":["a"]}');
    window.location.hash = '#/A/1';
    const start = schnappschuss(42, 'de');
    expect(start.hash).toBe('#/A/1');
    expect(start.seed).toBe(42);

    /* Weiterarbeiten: mehr Fortschritt, andere Station. */
    localStorage.setItem('modern-fortschritt-A', '{"01":["a"],"02":["b"]}');
    localStorage.setItem('modern-werte-A-02-rad', '{"gewinner":"Haus"}');
    window.location.hash = '#/A/4';

    stelleHer(start);

    expect(localStorage.getItem('modern-fortschritt-A')).toBe('{"01":["a"]}');
    expect(localStorage.getItem('modern-werte-A-02-rad')).toBeNull();
    expect(window.location.hash).toBe('#/A/1');
  });

  it('meldet, ob der Hash gewechselt hat — davon hängt ab, ob die Seite neu mountet', () => {
    window.location.hash = '#/A/1';
    const start = schnappschuss(1, 'de');
    expect(stelleHer(start)).toBe(false);
    window.location.hash = '#/A/3';
    expect(stelleHer(start)).toBe(true);
  });

  it('nimmt die Scrollposition mit und stellt sie wieder her', () => {
    let gerollt = -1;
    window.scrollTo = ((o: ScrollToOptions) => {
      gerollt = o.top ?? -1;
    }) as typeof window.scrollTo;
    Object.defineProperty(window, 'scrollY', { value: 640, configurable: true });

    const start = schnappschuss(1, 'de');
    expect(start.rollenY).toBe(640);

    stelleHer(start);
    expect(gerollt).toBe(640);
    /* Der Speicherpräfix ist App-Konfiguration; dieser Test prüft, dass
 * zustand.ts genau die beiden Übungsfamilien darunter mitnimmt. */
konfiguriere({ speicherPraefix: 'modern-' });

window.scrollTo = () => {};
  });

  it('rührt fremde Schlüssel nicht an', () => {
    localStorage.setItem('openai_api_key', 'geheim');
    localStorage.setItem('spur-slug', 'greenberry');
    stelleHer(schnappschuss(1, 'de'));
    expect(localStorage.getItem('openai_api_key')).toBe('geheim');
    expect(localStorage.getItem('spur-slug')).toBe('greenberry');
  });
});
