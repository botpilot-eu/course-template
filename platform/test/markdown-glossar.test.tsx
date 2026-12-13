import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Markdown, MarkdownZeile } from '@platform/bloecke/Markdown';

/* Konfiguration und Fixture-Content, wie eine App sie mitbringt. */
import '../fixture/aufbau';

window.scrollTo = () => {};

afterEach(() => cleanup());

describe('Markdown · Glossar-Marke', () => {
  it('hängt an **Temperatur** ein Dreieck, nicht an beliebigen Fettdruck', () => {
    const { container } = render(
      <Markdown text="Der Begriff **Temperatur** stammt aus der Physik. Die Zahlen sind **didaktisch gewählt**." />
    );
    const starken = [...container.querySelectorAll('strong')];
    const temp = starken.find((el) => el.textContent?.includes('Temperatur'));
    const didaktik = starken.find((el) => el.textContent?.includes('didaktisch'));
    expect(temp?.querySelector('.glossar-marke')).toBeTruthy();
    expect(didaktik?.querySelector('.glossar-marke')).toBeNull();
  });

  it('öffnet die Hintbox beim Klick und zeigt die Erklärung', () => {
    render(<Markdown text="Hier **Temperatur**." />);
    expect(document.querySelector('.glossar-tip')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Temperatur/ }));
    const tip = document.querySelector('.glossar-tip');
    expect(tip).toBeTruthy();
    expect(tip?.textContent).toMatch(/Sampling-Parameter|verformt die Verteilung/);
  });

  it('setzt in der Hintbox keine weitere Marke', () => {
    render(<Markdown text="**Überraschung** zählt." />);
    fireEvent.click(screen.getByRole('button', { name: /Überraschung/ }));
    const tip = document.querySelector('.glossar-tip');
    expect(tip).toBeTruthy();
    expect(tip?.querySelector('.glossar-marke')).toBeNull();
  });

  it('gilt auch für MarkdownZeile und Kursivsatz', () => {
    const { container } = render(<MarkdownZeile text="Ein *Kontextfenster* steuert." />);
    expect(container.querySelector('em')?.querySelector('.glossar-marke')).toBeTruthy();
    expect(container.querySelector('p')).toBeNull();
  });
});
