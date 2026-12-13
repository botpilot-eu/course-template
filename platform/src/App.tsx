/*
 * Wurzel der SPA: Routing auf Übersicht oder Übungsseite. Die Fenster der
 * angemeldeten Werkzeuge sitzen hier, nicht in UebungsSeite — die remountet
 * bei jedem Hash-Wechsel, und ein Feedback-Text oder eine laufende Aufnahme
 * soll das überstehen.
 *
 * Vorher standen hier vier Blöcke der Form {xAn && <XFenster/>} samt ihrem
 * An/Aus-Zustand. Jedes Werkzeug kennt sein An/Aus jetzt selbst (siehe
 * werkzeuge/registry.ts); Hilfe und Tour gehören der Plattform und bleiben.
 *
 * Angemeldet werden die Werkzeuge von der App, vor dem ersten Rendern —
 * siehe startPlattform() in start.tsx und modern/src/main.tsx.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { inhalt } from './inhalt/lade';
import { beiHilfeOffenWechsel, istHilfeOffen, ladeHilfeGesehen, schalteHilfe } from './hilfe';
import { beiTourOffenWechsel, istTourOffen } from './tour';
import { Hilfe } from './rahmen/Hilfe';
import { Tour } from './rahmen/Tour';
import { werkzeuge } from './werkzeuge/registry';
import { useHashRoute } from './useHashRoute';
import { t } from './texte';
import { Uebersicht } from './seiten/Uebersicht';
import { UebungsSeite } from './seiten/UebungsSeite';

export function App() {
  const route = useHashRoute();
  const [hilfeOffen, setHilfeOffen] = useState(istHilfeOffen);
  const [tourOffen, setTourOffen] = useState(istTourOffen);
  useEffect(() => {
    document.title = t('titel');
  }, []);
  useEffect(() => beiHilfeOffenWechsel(setHilfeOffen), []);
  useEffect(() => beiTourOffenWechsel(setTourOffen), []);
  useEffect(() => {
    if (!ladeHilfeGesehen()) schalteHilfe(true);
  }, []);

  let seite: ReactNode;
  if (route.seite === 'uebersicht') {
    seite = <Uebersicht />;
  } else {
    const uebung = inhalt.uebungen[route.id];
    seite = !uebung ? (
      <div className="uebersicht">
        <p className="lead">
          {t('uebung-unbekannt')} <a href="#/">{t('zurueck-zum-kurs')}</a>
        </p>
      </div>
    ) : (
      <UebungsSeite
        key={`${route.id}/${route.nr ?? ''}/${route.kapitel ?? ''}`}
        uebung={uebung}
        uebungsDir={inhalt.uebungsDirs[route.id]}
        startNr={route.nr}
        startKapitel={route.kapitel}
      />
    );
  }

  return (
    <>
      {seite}
      {werkzeuge().map(({ id, Fenster }) => (Fenster ? <Fenster key={id} /> : null))}
      {hilfeOffen && <Hilfe zu={() => schalteHilfe(false)} />}
      {tourOffen && <Tour />}
    </>
  );
}
