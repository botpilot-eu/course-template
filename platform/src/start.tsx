/*
 * Der Start der Plattform. Eine App ruft startPlattform() als letzte Zeile
 * ihres Einstiegs auf, nachdem sie Inhalt, Bausteine und Werkzeuge
 * angemeldet hat (siehe modern/src/main.tsx).
 *
 * Stand bis zur Plattform-Extraktion als src/main.tsx in der App. Was dort
 * app-eigen war, ist geblieben: der Import der Stylesheets und das Anmelden
 * der Werkzeuge. Was für jede Übung gleich ist — html lang setzen, die
 * gewählte Sprache merken, die Wurzel montieren und bei Sprachwechsel
 * remounten — steht jetzt hier.
 *
 * Der Remount über key={sprache} ist der Grund, warum diese Funktion
 * überhaupt eine eigene Komponente hat: bei SPRACHE=alle wechselt der Inhalt
 * zur Laufzeit, und der ganze Baum muss neu aufgebaut werden.
 */
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { SPRACHE, beiSprachwechsel, merkeSprache, spracheHtmlLang } from './sprache';
import { THEMA, wendeThemaAn } from './thema';

function Wurzel() {
  const [sprache, setSprache] = useState(SPRACHE);
  useEffect(() => beiSprachwechsel(setSprache), []);
  return <App key={sprache} />;
}

export function startPlattform({ wurzel = 'wurzel' }: { wurzel?: string } = {}): void {
  document.documentElement.lang = spracheHtmlLang(SPRACHE);
  merkeSprache(SPRACHE);
  /* Kein merken=false nötig: wendeThemaAn setzt nur das Attribut, das
   * index.html beim Laden schon aus demselben Speicherschlüssel gesetzt
   * hat (siehe uebung/makro/index.html) — hier zusätzlich für Umgebungen
   * ohne dieses Inline-Skript (Tests, andere Apps). */
  wendeThemaAn(THEMA);
  const knoten = document.getElementById(wurzel);
  if (!knoten) throw new Error(`Kein Element mit der Id "${wurzel}" — index.html prüfen.`);
  createRoot(knoten).render(<Wurzel />);
}
