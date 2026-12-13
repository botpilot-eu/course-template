/*
 * rahmen/Hilfe.tsx rendert nach platformhelp.md ein <details> je
 * angemeldetem Werkzeug mit hilfeAbschnitt — in rang-Reihenfolge, aus den
 * Textschlüsseln hilfe-<id>-titel/-text. Dieselbe Umkehr wie tourSchritte:
 * die Hilfe kennt kein Modul namentlich.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Hilfe } from '@platform/rahmen/Hilfe';
import { t } from '@platform/texte';
import { leereWerkzeuge, registriereWerkzeug } from '@platform/werkzeuge/registry';

/* Konfiguration + Fixture-Content, wie eine App es beim Einstieg tut —
 * liefert u. a. hilfe-feedback-* und hilfe-chat-* aus fixture/content/de. */
import '../fixture/aufbau';

describe('Hilfe-Abschnitte der Werkzeuge', () => {
  afterEach(() => {
    cleanup();
    leereWerkzeuge();
    document.body.innerHTML = '';
  });

  it('zeigt ein <details> je Werkzeug mit hilfeAbschnitt, in rang-Reihenfolge', () => {
    registriereWerkzeug({ id: 'chat', rang: 30, hilfeAbschnitt: true });
    registriereWerkzeug({ id: 'feedback', rang: 10, hilfeAbschnitt: true });

    const { container } = render(<Hilfe zu={() => {}} />);

    expect(screen.getByText(t('hilfe-feedback-titel'))).toBeTruthy();
    expect(screen.getByText(t('hilfe-chat-titel'))).toBeTruthy();

    const summaries = [...container.querySelectorAll('details summary')].map((el) => el.textContent);
    const feedbackIndex = summaries.indexOf(t('hilfe-feedback-titel'));
    const chatIndex = summaries.indexOf(t('hilfe-chat-titel'));
    expect(feedbackIndex).toBeGreaterThanOrEqual(0);
    expect(chatIndex).toBeGreaterThan(feedbackIndex); // rang 10 vor rang 30
  });

  it('ignoriert ein Werkzeug ohne hilfeAbschnitt', () => {
    registriereWerkzeug({ id: 'vertonung', rang: 20 });
    const { container } = render(<Hilfe zu={() => {}} />);
    expect(container.querySelectorAll('details summary')).toHaveLength(0);
  });

  it('blendet den Tour-Knopf aus, wenn tourSchritte() nichts anzubieten hat', () => {
    // Kein Werkzeug meldet tourSchritte an, und kein Rahmen-Selektor ist im DOM.
    render(<Hilfe zu={() => {}} />);
    expect(screen.queryByRole('button', { name: t('hilfe-tour-starten') })).toBeNull();
  });

  it('zeigt den Tour-Knopf, sobald ein Werkzeug einen auflösenden Schritt anmeldet', () => {
    document.body.innerHTML = '<button class="mein-tour-knopf"></button>';
    registriereWerkzeug({
      id: 'meins',
      rang: 5,
      tourSchritte: [{ id: 'meins', selektoren: ['.mein-tour-knopf'] }],
    });
    render(<Hilfe zu={() => {}} />);
    expect(screen.getByRole('button', { name: t('hilfe-tour-starten') })).toBeTruthy();
  });
});
