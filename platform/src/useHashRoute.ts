/*
 * Hash-Router: #/ (Übersicht), #/A (Übung, erste Station — die Adresszeile
 * wird auf #/A/<nr> nachgezogen), #/A/3 (Tab, bookmarkfähig),
 * #/A/kapitel-I (Kapitelseite). Kein Router-Paket nötig.
 */
import { useEffect, useState } from 'react';

export type Route = { seite: 'uebersicht' } | { seite: 'uebung'; id: string; nr?: number; kapitel?: string };

export function parseHash(hash: string): Route {
  const teile = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (teile.length === 0) return { seite: 'uebersicht' };
  const zweitesTeil = teile[1];
  const kapitelTreffer = zweitesTeil?.match(/^kapitel-(.+)$/);
  if (kapitelTreffer) return { seite: 'uebung', id: teile[0], kapitel: kapitelTreffer[1] };
  const nr = zweitesTeil !== undefined ? Number(zweitesTeil) : undefined;
  return { seite: 'uebung', id: teile[0], nr: Number.isFinite(nr) ? nr : undefined };
}

export function pfadZuUebung(id: string, nr?: number): string {
  return nr === undefined ? `#/${id}` : `#/${id}/${nr}`;
}

export function pfadZuKapitel(id: string, nr: string): string {
  return `#/${id}/kapitel-${nr}`;
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const horche = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', horche);
    return () => window.removeEventListener('hashchange', horche);
  }, []);
  return route;
}
