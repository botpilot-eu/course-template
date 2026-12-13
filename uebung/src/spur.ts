/*
 * Startet die Interaktions-Aufzeichnung (siehe module/spur/README.md). Bewusst
 * außerhalb des Komponentenbaums gestartet, damit sie nur über
 * src/werkzeuge.ts hereinkommt (an App.tsx hängt, nicht an UebungsSeite).
 */
import { startSpur } from '@modul/spur/runtime/spur';
import { setzeSpur } from '@modul/spur/instanz';
import { ladeVerfolgungAn } from '@modul/spur/verfolgung';
import catalog from 'spur:catalog';

export const spur = startSpur(catalog, { off: !ladeVerfolgungAn() });

setzeSpur(spur);

if (import.meta.env.DEV) {
  (window as unknown as { spur: typeof spur }).spur = spur;
}
