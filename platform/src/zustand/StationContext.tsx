/*
 * Der Kontext einer aktiven Station: Signale melden (Auto-Häkchen der
 * Aufträge), Erledigt-Status, Weiter-Navigation — und ein winziger
 * tab-lokaler Wertespeicher, damit mehrere Custom-Bausteine eines Tabs
 * Zustand teilen können (im Original teilte die eine App-Funktion alles).
 *
 * Die Seite rendert <StationProvider key={tabDir} …>; über "speicher" wird
 * der Wertespeicher je Station in localStorage gehalten, damit ein Versuch
 * Stationswechsel und Reload überlebt.
 */
import { speicher } from '../konfig';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { Tab } from '../inhalt/schema';

export interface StationApi {
  tab: Tab;
  signale: ReadonlySet<string>;
  erledigt: boolean;
  /* Gewählter Weg: gründlich zeigt Vertiefungen, die der Schnellweg auslässt. */
  gruendlich: boolean;
  /* Von Custom-Bausteinen gerufen, wenn eine Handlung gelungen ist. */
  melde: (signal: string) => void;
  /*
   * Gegenstück zu melde() für Signale, die an einem *Schalterzustand* hängen
   * statt an einer einmaligen Handlung. Ohne das behauptete ein Häkchen, ein
   * Schalter sei an, während er sichtbar aus war. Für einmalige Handlungen
   * ("Gespräch geführt") gilt weiter: einmal getan ist getan.
   */
  widerrufe: (signal: string) => void;
  /* Selbst-Häkchen eines Auftrags umschalten (Index in tab.auftraege). */
  schalteSelbst: (index: number) => void;
  /* Der Weiter-Knopf: zur nächsten Station. */
  weiter: () => void;
  /* Navigation zu einem benannten Ziel: buch, sortierbrett, station-<nr>. */
  aufZiel: (ziel: string) => void;
}

const StationContext = createContext<StationApi | null>(null);

type Werte = Record<string, unknown>;
type WerteStore = [Werte, (aendere: (w: Werte) => Werte) => void];
const WerteContext = createContext<WerteStore | null>(null);

/*
 * Der Wertespeicher überlebt Reload und Stationswechsel, sofern die Station
 * einen "speicher"-Schlüssel bekommt. Ohne das behauptete die Anwendung zwei
 * Dinge gleichzeitig: Der Fortschritt (localStorage) meldete die Station als
 * erledigt und zeigte die Abschlusskästen, während der Versuch daneben wieder
 * bei null stand — leere Notizblöcke unter einer fertigen Auswertung.
 */
export const WERTE_FAMILIE = 'werte-';
const WERTE_SCHLUESSEL = (id: string) => speicher(WERTE_FAMILIE + id);

function ladeWerte(id?: string): Werte {
  if (!id) return {};
  try {
    const roh = localStorage.getItem(WERTE_SCHLUESSEL(id));
    const daten = roh ? (JSON.parse(roh) as unknown) : {};
    return typeof daten === 'object' && daten !== null && !Array.isArray(daten) ? (daten as Werte) : {};
  } catch {
    return {};
  }
}

export function StationProvider({
  api,
  speicher,
  children,
}: {
  api: StationApi;
  speicher?: string; // "<Übung>-<Stationsverzeichnis>"; fehlt er, gilt der Speicher nur für die Sitzung
  children: ReactNode;
}) {
  const [werte, setWerte] = useState<Werte>(() => ladeWerte(speicher));
  const aendere = useCallback(
    (f: (w: Werte) => Werte) =>
      setWerte((alt) => {
        const neu = f(alt);
        if (speicher) {
          try {
            localStorage.setItem(WERTE_SCHLUESSEL(speicher), JSON.stringify(neu));
          } catch {
            /* privates Fenster o. ä. — der Versuch gilt dann nur für die Sitzung */
          }
        }
        return neu;
      }),
    [speicher]
  );
  return (
    <StationContext.Provider value={api}>
      <WerteContext.Provider value={[werte, aendere]}>{children}</WerteContext.Provider>
    </StationContext.Provider>
  );
}

export function nutzeStation(): StationApi {
  const api = useContext(StationContext);
  if (!api) throw new Error('nutzeStation() funktioniert nur innerhalb eines <StationProvider>');
  return api;
}

/* Wie useState, aber je Tab geteilt: gleicher Name = gleicher Wert in allen Bausteinen. */
export function nutzeTabWert<T>(name: string, start: T): [T, (v: T | ((alt: T) => T)) => void] {
  const store = useContext(WerteContext);
  if (!store) throw new Error('nutzeTabWert() funktioniert nur innerhalb eines <StationProvider>');
  const [werte, aendere] = store;
  const wert = (name in werte ? werte[name] : start) as T;
  const setz = useCallback(
    (v: T | ((alt: T) => T)) => {
      aendere((w) => {
        const alt = (name in w ? w[name] : start) as T;
        const neu = typeof v === 'function' ? (v as (alt: T) => T)(alt) : v;
        return { ...w, [name]: neu };
      });
    },
    // start ist der Anfangswert des ersten Aufrufs — bewusst nicht in den Deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name, aendere]
  );
  return [wert, setz];
}
