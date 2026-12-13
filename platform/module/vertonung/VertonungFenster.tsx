/*
 * Das Werkzeugfenster der Vertonung: aufnehmen, Szenen ordnen, abspielen,
 * Ereignisse nachbessern, Folien einblenden, als Zip abgeben und einlesen.
 *
 * Frei schwebend wie das Feedback- und das Chatfenster, mit derselben
 * Zieh-Geometrie und derselben Breite — aber in der Mitte rechts, damit sich
 * die drei Fenster nicht überlagern, wenn alle offen sind. Geöffnet wird es
 * über das Mikrofon-Symbol im Kopf, geschlossen über das ✕ in der Kopfleiste.
 *
 * Es sitzt in App.tsx neben der Route, nicht in UebungsSeite: eine Szene darf
 * über Stationsgrenzen laufen, und die remountet bei jedem Wechsel.
 *
 * Zwei Tasten bedienen die Aufnahme, ohne dass man ins Fenster greifen muss
 * (jeder Griff ins Fenster wäre eine Unterbrechung der Präsentation):
 * Leertaste hält an und weiter, „B" blendet die nächste Folie ein und die
 * laufende wieder aus.
 *
 * Die Szene entsteht schon beim Start der Aufnahme, nicht erst am Ende —
 * sonst gäbe es während der Aufnahme keine Folienliste, in die „B" die
 * Einblendzeiten schreiben könnte.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { t, tf, zahl } from '@platform/texte';
import { SPRACHE } from '@platform/sprache';
import { useZiehFenster } from '@platform/rahmen/useZiehFenster';
import { holeMikrofon, starteAufnahme, type Aufnahme } from './aufnahme';
import { raeumeBuehne, setzeBuehnenbild } from './buehnenbild';
import { setzVertonungAn } from './einstellungen';
import { baueZip, lesePaket, naechsteKennung, raeumeVerwaisteDateien, szenenOrdner } from './paket';
import { erzeugeSpeicher, type Speicher } from './speicher';
import { neuerSeed } from './zufall';
import { fensterWeichtAb } from './zeitachse';
import { starteWiedergabe, type Wiedergabe } from './wiedergabe';
import {
  erzeugeStandardProjekt,
  medienSchluessel,
  neueMedienId,
  neuesProjekt,
  VertonungsFehler,
  type Ereignis,
  type Medienmarke,
  type Projekt,
  type Szene,
} from './typen';

const FENSTER_BREITE = 320;
const FENSTER_HOEHE_SCHAETZUNG = 460;
const KLICKRING_MS = 220;

function sekunden(ms: number): string {
  return tf('vertonung-sekunden', { s: zahl(ms / 1000, 1) });
}

function lade(daten: Uint8Array, name: string): void {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const url = URL.createObjectURL(new Blob([daten as BlobPart], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}

function endungVon(name: string): string {
  const punkt = name.lastIndexOf('.');
  return punkt > 0 ? name.slice(punkt + 1).toLowerCase() : 'png';
}

/* File.arrayBuffer() gibt es nicht überall (jsdom im Test, ältere Browser) —
 * derselbe Rückfall auf FileReader wie in EinstellungenDialog.tsx. */
function alsPuffer(datei: File): Promise<ArrayBuffer> {
  if (typeof datei.arrayBuffer === 'function') return datei.arrayBuffer();
  return new Promise((fertig, schiefgegangen) => {
    const leser = new FileReader();
    leser.onload = () => fertig(leser.result as ArrayBuffer);
    leser.onerror = () => schiefgegangen(leser.error);
    leser.readAsArrayBuffer(datei);
  });
}

/* Tasten dürfen nicht zuschlagen, während jemand einen Szenennamen tippt. */
function tipptGerade(ziel: EventTarget | null): boolean {
  if (!(ziel instanceof HTMLElement)) return false;
  return (
    ziel instanceof HTMLInputElement ||
    ziel instanceof HTMLTextAreaElement ||
    ziel instanceof HTMLSelectElement ||
    ziel.isContentEditable
  );
}

export function VertonungFenster() {
  const { fensterRef, pos, startZiehen } = useZiehFenster('mitte-rechts', FENSTER_BREITE, FENSTER_HOEHE_SCHAETZUNG);
  const [speicher, setSpeicher] = useState<Speicher | null>(null);
  const [projekte, setProjekte] = useState<Projekt[]>([erzeugeStandardProjekt()]);
  const [projektIndex, setProjektIndex] = useState(0);
  const [szeneZumVerschieben, setSzeneZumVerschieben] = useState<Szene | null>(null);
  const [projektNeuOffen, setProjektNeuOffen] = useState(false);
  const [projektLoeschenModus, setProjektLoeschenModus] = useState<'abfrage' | 'bestaetigung' | null>(null);
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const [nimmtAuf, setNimmtAuf] = useState(false);
  /* Zwischen dem Klick und dem laufenden Rekorder liegt die Mikrofonabfrage,
   * die der Nutzer erst bestätigen muss — in dieser Zeit ist nimmtAuf noch
   * falsch. Ohne eigenes Merkmal startete ein zweiter Klick eine zweite
   * Aufnahme, deren Listener niemand mehr abmeldet. */
  const [startet, setStartet] = useState(false);
  const [pausiert, setPausiert] = useState(false);
  const [zeit, setZeit] = useState(0);
  const [pegel, setPegel] = useState(0);
  const [spieltId, setSpieltId] = useState<string | null>(null);
  const [spielPause, setSpielPause] = useState(false);
  const [verloren, setVerloren] = useState<Set<number>>(new Set());
  const [folien, setFolien] = useState<Map<string, string>>(new Map());
  const [fehler, setFehler] = useState('');
  const [meldung, setMeldung] = useState('');
  const [hinweis, setHinweis] = useState('');
  const [wahlOffen, setWahlOffen] = useState(false);
  const [countdown, setCountdown] = useState<number | 'los' | null>(null);

  const countdownTimerRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const speicherRef = useRef<Speicher | null>(null);
  const projekteRef = useRef<Projekt[]>([erzeugeStandardProjekt()]);
  const projektIndexRef = useRef(0);
  const szenenRef = useRef<Szene[]>([]);
  const aufnahmeRef = useRef<Aufnahme | null>(null);
  const aufnahmeSzeneRef = useRef<string | null>(null);
  const vorbereiteterStromRef = useRef<MediaStream | null>(null);
  const vorbereiteterFehlerRef = useRef<string | undefined>(undefined);
  const wiedergabeRef = useRef<Wiedergabe | null>(null);
  const tonUrlRef = useRef<string | null>(null);
  const zipEingabe = useRef<HTMLInputElement>(null);
  const bildEingabe = useRef<HTMLInputElement>(null);

  const aktuellesProjekt = projekte[projektIndex] ?? projekte[0] ?? erzeugeStandardProjekt();
  const szenen = aktuellesProjekt.szenen;
  const szene = szenen.find((s) => s.id === gewaehlt);
  /* Solange aufgenommen wird, der Countdown läuft oder die Mikrofonabfrage noch offen ist —
   * bleibt alles gesperrt, was die laufende Szene durcheinanderbrächte. */
  const gesperrt = nimmtAuf || startet || countdown !== null;

  useEffect(() => {
    projekteRef.current = projekte;
  }, [projekte]);

  useEffect(() => {
    projektIndexRef.current = projektIndex;
  }, [projektIndex]);

  useEffect(() => {
    szenenRef.current = szenen;
  }, [szenen]);

  useEffect(() => {
    let lebt = true;
    void erzeugeSpeicher().then(async (s) => {
      if (!lebt) {
        s.schliesse();
        return;
      }
      speicherRef.current = s;
      const pListe = await s.leseProjekte();
      const gueltig = pListe.length > 0 ? pListe : [erzeugeStandardProjekt()];
      if (!lebt) {
        s.schliesse();
        return;
      }
      setSpeicher(s);
      projekteRef.current = gueltig;
      setProjekte(gueltig);
      setProjektIndex(0);
      projektIndexRef.current = 0;
      const ersteSzenen = gueltig[0]?.szenen ?? [];
      szenenRef.current = ersteSzenen;
      /* Gleich die erste Szene wählen: ohne Auswahl gäbe es weder Zeitregler
       * noch Folien- und Ereignisliste, und man müsste erst raten, dass ein
       * Klick in den Szenennamen sie hervorholt. */
      if (ersteSzenen.length > 0) setGewaehlt(ersteSzenen[0].id);
    });
    return () => {
      lebt = false;
      speicherRef.current?.schliesse();
      speicherRef.current = null;
    };
  }, []);

  /* ---- Projekten- und Szenenliste schreiben ---- */

  const merkeProjekte = useCallback(async (neu: Projekt[]) => {
    const gueltig = neu.length > 0 ? neu : [erzeugeStandardProjekt()];
    projekteRef.current = gueltig;
    setProjekte(gueltig);
    try {
      await speicherRef.current?.schreibeProjekte(gueltig);
    } catch {
      /* Ein klemmender Speicher darf die laufende Aufnahme nicht abbrechen. */
    }
  }, []);

  const merke = useCallback(
    async (neueSzenen: Szene[]) => {
      const pListe = projekteRef.current;
      const pIdx = projektIndexRef.current;
      const neu = pListe.map((p, idx) => (idx === pIdx ? { ...p, szenen: neueSzenen } : p));
      szenenRef.current = neueSzenen;
      projekteRef.current = neu;
      setProjekte(neu);
      try {
        await speicherRef.current?.schreibeProjekte(neu);
      } catch {
        /* Ein klemmender Speicher darf die laufende Aufnahme nicht abbrechen. */
      }
    },
    []
  );

  const aendere = useCallback(
    (id: string, wandle: (s: Szene) => Szene) => {
      const aktuelleSzenen = projekteRef.current[projektIndexRef.current]?.szenen ?? [];
      void merke(aktuelleSzenen.map((s) => (s.id === id ? wandle(s) : s)));
    },
    [merke]
  );

  /* ---- Object-URLs der Folien der gewählten Szene ----
   *
   * Einmal je Datei, nicht je Eintrag: nach dem Duplizieren zeigen mehrere
   * Einträge auf dasselbe Bild. */

  const dateiliste = szene ? [...new Set(szene.medien.map((m) => m.datei))].sort().join('|') : '';

  useEffect(() => {
    if (!speicher || dateiliste === '') {
      setFolien(new Map());
      return;
    }
    let lebt = true;
    const erzeugte: string[] = [];
    void (async () => {
      const karte = new Map<string, string>();
      for (const pfad of dateiliste.split('|')) {
        const stueck = await speicher.holeDatei(pfad);
        if (!stueck || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') continue;
        const url = URL.createObjectURL(new Blob([stueck.daten], { type: stueck.typ }));
        erzeugte.push(url);
        karte.set(pfad, url);
      }
      if (!lebt) {
        for (const u of erzeugte) URL.revokeObjectURL(u);
        return;
      }
      setFolien(karte);
    })();
    return () => {
      lebt = false;
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function')
        for (const u of erzeugte) URL.revokeObjectURL(u);
    };
  }, [speicher, dateiliste]);

  const gibTonFrei = useCallback(() => {
    if (tonUrlRef.current && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function')
      URL.revokeObjectURL(tonUrlRef.current);
    tonUrlRef.current = null;
  }, []);

  const brichCountdownAb = useCallback(() => {
    countdownTimerRef.current.forEach((t) => clearTimeout(t));
    countdownTimerRef.current = [];
    if (vorbereiteterStromRef.current) {
      vorbereiteterStromRef.current.getTracks().forEach((t) => t.stop());
      vorbereiteterStromRef.current = null;
    }
    vorbereiteterFehlerRef.current = undefined;
    setCountdown(null);
    setStartet(false);
  }, []);

  /* Beim Schließen des Fensters darf weder ein Mikrofon offen bleiben noch
   * eine Wiedergabe weiterlaufen — beide hängen an Listenern auf document. */
  useEffect(
    () => () => {
      brichCountdownAb();
      wiedergabeRef.current?.halteAn();
      void aufnahmeRef.current?.abbrechen();
      raeumeBuehne();
      gibTonFrei();
      speicherRef.current?.schliesse();
    },
    [brichCountdownAb, gibTonFrei]
  );

  /* Escape bricht alle offenen Dialoge und den Countdown ab. */
  useEffect(() => {
    if (countdown === null && !wahlOffen && !szeneZumVerschieben && !projektLoeschenModus && !projektNeuOffen) return;
    const taste = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (countdown !== null) brichCountdownAb();
        if (wahlOffen) setWahlOffen(false);
        if (szeneZumVerschieben) setSzeneZumVerschieben(null);
        if (projektLoeschenModus) setProjektLoeschenModus(null);
        if (projektNeuOffen) setProjektNeuOffen(false);
      }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [countdown, wahlOffen, szeneZumVerschieben, projektLoeschenModus, projektNeuOffen, brichCountdownAb]);

  /* ---- Wiedergabe ---- */

  const halteAn = useCallback(() => {
    wiedergabeRef.current?.halteAn();
    wiedergabeRef.current = null;
    setSpieltId(null);
    setSpielPause(false);
    setHinweis('');
    raeumeBuehne();
    gibTonFrei();
  }, [gibTonFrei]);

  const spieleAb = useCallback(
    async (ziel: Szene, abMs = 0) => {
      const s = speicherRef.current;
      if (!s || aufnahmeRef.current) return;
      halteAn();
      setFehler('');
      setVerloren(new Set());
      setHinweis(
        fensterWeichtAb(ziel.start.fenster, { breite: window.innerWidth, hoehe: window.innerHeight })
          ? tf('vertonung-fenster-anders', { breite: ziel.start.fenster.breite, hoehe: ziel.start.fenster.hoehe })
          : ''
      );

      if (ziel.audio) {
        const stueck = await s.holeDatei(ziel.audio);
        if (stueck && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function')
          tonUrlRef.current = URL.createObjectURL(new Blob([stueck.daten], { type: stueck.typ }));
      }

      setSpieltId(ziel.id);
      setSpielPause(false);
      let letztesMedium: Medienmarke | undefined;
      let klickBis = 0;
      setzeBuehnenbild({ laeuft: true, zeiger: null, klick: false });

      wiedergabeRef.current = starteWiedergabe({
        szene: ziel,
        ...(tonUrlRef.current !== null ? { tonUrl: tonUrlRef.current } : {}),
        ...(abMs > 0 ? { abMs } : {}),
        beiZeit: setZeit,
        beiZeiger: (p) => {
          const url = letztesMedium ? folien.get(letztesMedium.datei) : undefined;
          setzeBuehnenbild({
            laeuft: true,
            zeiger: p,
            klick: performance.now() < klickBis,
            ...(letztesMedium && url ? { medium: { url, art: letztesMedium.art } } : {}),
          });
        },
        beiMedium: (m) => {
          letztesMedium = m;
        },
        beiKlick: () => {
          klickBis = performance.now() + KLICKRING_MS;
        },
        beiVerlust: (e: Ereignis) => {
          setVerloren((alt) => new Set(alt).add(e.ms));
        },
        beiEnde: () => {
          wiedergabeRef.current = null;
          setSpieltId(null);
          setSpielPause(false);
          raeumeBuehne();
          gibTonFrei();
        },
      });
    },
    [folien, gibTonFrei, halteAn]
  );

  /* ---- Aufnahme ---- */

  const beginne = useCallback(
    async (ersetzt?: string, vorhandenerStrom?: MediaStream | null, mikrofonFehler?: string) => {
      const s = speicherRef.current;
      if (!s || nimmtAuf) return;
      setStartet(true);
      setFehler('');
      setMeldung('');
      halteAn();

      const liste = szenenRef.current;
      const alt = ersetzt ? liste.find((x) => x.id === ersetzt) : undefined;
      const id = ersetzt ?? naechsteKennung(liste);
      const seed = neuerSeed();

      try {
        const aufnahme = await starteAufnahme({
          speicher: s,
          pfad: `${szenenOrdner(id)}ton.webm`,
          sprache: SPRACHE,
          seed,
          ...(vorhandenerStrom !== undefined ? { vorhandenerStrom } : {}),
          ...(mikrofonFehler !== undefined ? { mikrofonFehler } : {}),
          beiZeit: setZeit,
          beiPegel: setPegel,
        });

        /* Die Szene entsteht jetzt, damit „B" eine Folienliste zum Beschreiben
         * hat. Beim Neuaufnehmen bleiben Name und Folien erhalten — aber ohne
         * Zeiten, denn die alte Zeitachse gilt nicht mehr. */
        const frisch: Szene = {
          id,
          name: alt?.name ?? tf('vertonung-szene-standard', { n: liste.length + 1 }),
          dauerMs: 0,
          start: aufnahme.start,
          ereignisse: [],
          zeiger: { abstandMs: 100, punkte: [] },
          medien: (alt?.medien ?? []).map((m) => ({ id: m.id ?? neueMedienId(), datei: m.datei, art: m.art })),
        };
        await merke(alt ? liste.map((x) => (x.id === id ? frisch : x)) : [...liste, frisch]);

        aufnahmeRef.current = aufnahme;
        aufnahmeSzeneRef.current = id;
        if (aufnahme.mikrofonFehler) setFehler(tf('vertonung-mikrofon-fehler', { grund: aufnahme.mikrofonFehler }));
        setNimmtAuf(true);
        setPausiert(false);
        setZeit(0);
        setGewaehlt(id);
        setzeBuehnenbild({ laeuft: true, zeiger: null, klick: false });
      } catch (fehlschlag) {
        setFehler(fehlschlag instanceof Error ? fehlschlag.message : String(fehlschlag));
      } finally {
        setStartet(false);
      }
    },
    [halteAn, merke, nimmtAuf]
  );

  const starteCountdown = useCallback(
    async (zielId?: string) => {
      brichCountdownAb();
      setWahlOffen(false);
      setStartet(true);
      setFehler('');

      /* Mikrofonfreigabe VOR dem Countdown abfragen */
      const mikro = await holeMikrofon();
      if ('strom' in mikro) {
        vorbereiteterStromRef.current = mikro.strom;
        vorbereiteterFehlerRef.current = undefined;
      } else {
        vorbereiteterStromRef.current = null;
        vorbereiteterFehlerRef.current = mikro.fehler;
      }

      setStartet(false);
      setCountdown(3);

      const istTest = typeof process !== 'undefined' && process.env.NODE_ENV === 'test';
      const schrittMs = istTest ? 20 : 800;
      const losMs = istTest ? 10 : 400;

      const timer1 = setTimeout(() => {
        setCountdown(2);
      }, schrittMs);

      const timer2 = setTimeout(() => {
        setCountdown(1);
      }, schrittMs * 2);

      const timer3 = setTimeout(() => {
        setCountdown('los');
      }, schrittMs * 3);

      const timer4 = setTimeout(() => {
        setCountdown(null);
        countdownTimerRef.current = [];
        const strom = vorbereiteterStromRef.current;
        const mikFehler = vorbereiteterFehlerRef.current;
        vorbereiteterStromRef.current = null;
        vorbereiteterFehlerRef.current = undefined;
        void beginne(zielId, strom, mikFehler);
      }, schrittMs * 3 + losMs);

      countdownTimerRef.current = [timer1, timer2, timer3, timer4];
    },
    [beginne, brichCountdownAb]
  );

  const klickAufnehmen = () => {
    if (gesperrt || speicher === null) return;
    if (szenen.length === 0) {
      starteCountdown(undefined);
    } else {
      setWahlOffen(true);
    }
  };

  const beende = async () => {
    const aufnahme = aufnahmeRef.current;
    const id = aufnahmeSzeneRef.current;
    if (!aufnahme || !id) return;
    aufnahmeRef.current = null;
    aufnahmeSzeneRef.current = null;
    const ergebnis = await aufnahme.beende();
    setNimmtAuf(false);
    setPausiert(false);
    setPegel(0);
    raeumeBuehne();

    await merke(
      szenenRef.current.map((s) =>
        s.id === id
          ? {
              ...s,
              dauerMs: ergebnis.dauerMs,
              start: aufnahme.start,
              ...(ergebnis.audio !== undefined ? { audio: ergebnis.audio } : {}),
              ereignisse: ergebnis.ereignisse,
              zeiger: ergebnis.zeiger,
              /* Eine Folie, die beim Stopp noch stand, endet mit der Szene —
               * sonst bliebe sie ohne Ausblendzeit und damit unsichtbar. */
              medien: s.medien.map((m) =>
                m.abMs !== undefined && m.bisMs === undefined ? { ...m, bisMs: ergebnis.dauerMs } : m
              ),
            }
          : s
      )
    );
    setZeit(0);
  };

  const schalteAufnahmePause = useCallback(() => {
    const aufnahme = aufnahmeRef.current;
    if (!aufnahme) return;
    if (aufnahme.pausiert()) aufnahme.setzeFort();
    else aufnahme.pausiere();
    setPausiert(aufnahme.pausiert());
  }, []);

  /* ---- „B": die nächste Folie ein-, die laufende ausblenden ---- */

  const schalteFolie = useCallback(() => {
    const aufnahme = aufnahmeRef.current;
    const id = aufnahmeSzeneRef.current;
    if (!aufnahme || !id) return;
    const aktuell = szenenRef.current.find((s) => s.id === id);
    if (!aktuell) return;
    const ms = aufnahme.uhr();

    const offen = aktuell.medien.findIndex((m) => m.abMs !== undefined && m.bisMs === undefined);
    if (offen >= 0) {
      aendere(id, (s) => ({
        ...s,
        medien: s.medien.map((m, i) => (i === offen ? { ...m, bisMs: ms } : m)),
      }));
      setzeBuehnenbild({ laeuft: true, zeiger: null, klick: false });
      return;
    }

    const naechste = aktuell.medien.findIndex((m) => m.abMs === undefined);
    if (naechste < 0) return; // keine wartende Folie — dann passiert nichts
    const folie = aktuell.medien[naechste];
    aendere(id, (s) => ({
      ...s,
      medien: s.medien.map((m, i) => (i === naechste ? { ...m, abMs: ms } : m)),
    }));
    const url = folien.get(folie.datei);
    setzeBuehnenbild({
      laeuft: true,
      zeiger: null,
      klick: false,
      ...(url ? { medium: { url, art: folie.art } } : {}),
    });
  }, [aendere, folien]);

  /* Tastenhörer nur, solange aufgenommen wird. */
  useEffect(() => {
    if (!nimmtAuf) return;
    const taste = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || tipptGerade(e.target)) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        schalteAufnahmePause();
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        schalteFolie();
      }
    };
    window.addEventListener('keydown', taste, true);
    return () => window.removeEventListener('keydown', taste, true);
  }, [nimmtAuf, schalteAufnahmePause, schalteFolie]);

  /* ---- Projektverwaltung ---- */

  const wechsleProjekt = (zielIndex: number) => {
    if (gesperrt || zielIndex < 0 || zielIndex >= projekte.length) return;
    halteAn();
    setProjektIndex(zielIndex);
    projektIndexRef.current = zielIndex;
    const zielSzenen = projekte[zielIndex]?.szenen ?? [];
    szenenRef.current = zielSzenen;
    setGewaehlt(zielSzenen[0]?.id ?? null);
    setZeit(0);
  };

  const benenneProjektUm = (name: string) => {
    const neu = projekteRef.current.map((p, idx) => (idx === projektIndexRef.current ? { ...p, name } : p));
    void merkeProjekte(neu);
  };

  const fuegeProjektHinzu = () => {
    if (gesperrt) return;
    const neuerName = tf('vertonung-projekt-standard-n', { n: projekteRef.current.length + 1 });
    const p = neuesProjekt(neuerName);
    const neu = [...projekteRef.current, p];
    const neuerIndex = neu.length - 1;
    void merkeProjekte(neu);
    setProjektIndex(neuerIndex);
    projektIndexRef.current = neuerIndex;
    szenenRef.current = [];
    setGewaehlt(null);
    setZeit(0);
  };

  const frageProjektLoeschen = () => {
    if (gesperrt) return;
    setProjektLoeschenModus('abfrage');
  };

  const loescheAktuellesProjekt = async () => {
    const s = speicherRef.current;
    const liste = projekteRef.current;
    const pIdx = projektIndexRef.current;
    const zuLoeschendes = liste[pIdx];
    if (!zuLoeschendes) return;

    halteAn();

    const rest = liste.filter((_, idx) => idx !== pIdx);
    const neu = rest.length > 0 ? rest : [erzeugeStandardProjekt()];
    const neuerIndex = Math.max(0, Math.min(pIdx, neu.length - 1));

    await merkeProjekte(neu);
    if (s) {
      const alleUebrigenSzenen = neu.flatMap((p) => p.szenen);
      await raeumeVerwaisteDateien(alleUebrigenSzenen, s);
    }

    setProjektIndex(neuerIndex);
    projektIndexRef.current = neuerIndex;
    const neueSzenen = neu[neuerIndex]?.szenen ?? [];
    szenenRef.current = neueSzenen;
    setGewaehlt(neueSzenen[0]?.id ?? null);
    setZeit(0);
    setProjektLoeschenModus(null);
  };

  const verschiebeSzeneInProjekt = (zuVerschiebende: Szene, zielProjektId: string) => {
    const pListe = projekteRef.current;
    const pIdx = projektIndexRef.current;
    const zielProjekt = pListe.find((p) => p.id === zielProjektId);
    if (!zielProjekt) return;

    const neu = pListe.map((p, idx) => {
      if (idx === pIdx) {
        return { ...p, szenen: p.szenen.filter((s) => s.id !== zuVerschiebende.id) };
      }
      if (p.id === zielProjektId) {
        return { ...p, szenen: [...p.szenen, zuVerschiebende] };
      }
      return p;
    });

    void merkeProjekte(neu);
    setSzeneZumVerschieben(null);
    const restSzenen = neu[pIdx]?.szenen ?? [];
    szenenRef.current = restSzenen;
    if (gewaehlt === zuVerschiebende.id) {
      setGewaehlt(restSzenen[0]?.id ?? null);
    }
  };

  /* ---- Ordnen ---- */

  const verschiebe = (id: string, richtung: -1 | 1) => {
    const liste = szenenRef.current;
    const i = liste.findIndex((s) => s.id === id);
    const j = i + richtung;
    if (i < 0 || j < 0 || j >= liste.length) return;
    const neu = [...liste];
    [neu[i], neu[j]] = [neu[j], neu[i]];
    void merke(neu);
  };

  const loescheSzene = async (id: string) => {
    const s = speicherRef.current;
    if (!s) return;
    if (spieltId === id) halteAn();
    const rest = szenenRef.current.filter((x) => x.id !== id);
    await merke(rest);
    const alleUebrigenSzenen = projekteRef.current.flatMap((p, idx) =>
      idx === projektIndexRef.current ? rest : p.szenen
    );
    await raeumeVerwaisteDateien(alleUebrigenSzenen, s);
    if (gewaehlt === id) setGewaehlt(rest[0]?.id ?? null);
  };

  /* ---- Zip ---- */

  const exportiere = async (liste: Szene[], name: string) => {
    const s = speicherRef.current;
    if (!s) return;
    try {
      lade(await baueZip(liste, s, `modern-${SPRACHE}`), name);
    } catch (e) {
      setFehler(e instanceof VertonungsFehler ? e.message : String(e));
    }
  };

  const importiere = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const datei = e.target.files?.[0];
    if (e.target) e.target.value = '';
    const s = speicherRef.current;
    if (!datei || !s) return;
    setFehler('');
    try {
      const vorher = szenenRef.current.length;
      const neu = await lesePaket(await alsPuffer(datei), s, szenenRef.current);
      await merke(neu);
      setMeldung(tf('vertonung-import-erfolg', { n: neu.length - vorher }));
    } catch (fehlschlag) {
      setFehler(
        tf('vertonung-import-fehler', {
          grund: fehlschlag instanceof Error ? fehlschlag.message : String(fehlschlag),
        })
      );
    }
  };

  /* ---- Folien ---- */

  const fuegeBildEin = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const datei = e.target.files?.[0];
    if (e.target) e.target.value = '';
    const s = speicherRef.current;
    if (!datei || !s || !szene) return;
    const pfad = `${szenenOrdner(szene.id)}${datei.name}`;
    await s.legeDatei(pfad, { typ: datei.type || 'image/png', daten: await alsPuffer(datei) });
    /* Ohne Zeiten: die Folie wartet darauf, mit „B" eingeblendet zu werden. */
    aendere(szene.id, (x) => ({
      ...x,
      medien: [...x.medien, { id: neueMedienId(), datei: pfad, art: 'voll' }],
    }));
  };

  const blendeAus = (index: number) => {
    if (!szene) return;
    aendere(szene.id, (s) => ({
      ...s,
      medien: s.medien.map((m, i) => (i === index ? { id: m.id, datei: m.datei, art: m.art } : m)),
    }));
  };

  const dupliziere = (index: number) => {
    if (!szene) return;
    aendere(szene.id, (s) => {
      const vorlage = s.medien[index];
      if (!vorlage) return s;
      return { ...s, medien: [...s.medien, { id: neueMedienId(), datei: vorlage.datei, art: vorlage.art }] };
    });
  };

  const loescheBild = async (index: number) => {
    const s = speicherRef.current;
    if (!szene || !s) return;
    const rest = szenenRef.current.map((x) =>
      x.id === szene.id ? { ...x, medien: x.medien.filter((_, i) => i !== index) } : x
    );
    await merke(rest);
    /* Die Bilddatei fällt erst weg, wenn kein Eintrag mehr auf sie zeigt. */
    await raeumeVerwaisteDateien(rest, s);
  };

  /* ---- Zeitregler ---- */

  const spieltGewaehlte = szene !== undefined && spieltId === szene.id;

  const schalteWiedergabe = () => {
    if (!szene || gesperrt) return;
    const lauf = wiedergabeRef.current;
    if (!spieltGewaehlte || !lauf) {
      void spieleAb(szene, zeit);
      return;
    }
    if (lauf.pausiert()) {
      lauf.setzeFort();
      setSpielPause(false);
    } else {
      lauf.pausiere();
      setSpielPause(true);
    }
  };

  const suche = (ms: number) => {
    setZeit(ms);
    if (spieltGewaehlte) wiedergabeRef.current?.springe(ms);
  };

  useEffect(() => {
    /* Szenenwechsel setzt den Regler zurück, damit er nicht die Zeit einer
     * anderen Szene anzeigt. */
    if (!nimmtAuf && !spieltId) setZeit(0);
  }, [gewaehlt, nimmtAuf, spieltId]);

  return (
    <div
      ref={fensterRef}
      className="vertonung-fenster"
      role="region"
      aria-label={t('vertonung-titel')}
      style={{ left: pos.left, top: pos.top, right: 'auto' }}
    >
      <div className="vertonung-griff" onPointerDown={startZiehen}>
        <h3>{t('vertonung-titel')}</h3>
        <div className="vertonung-werkzeuge" onPointerDown={(e) => e.stopPropagation()}>
          <span className="vertonung-uhr">{sekunden(zeit)}</span>
          <button
            type="button"
            className="vertonung-schliessen"
            onClick={() => setzVertonungAn(false)}
            aria-label={t('schliessen')}
            title={t('schliessen')}
          >
            ✕
          </button>
        </div>
      </div>

      <div className="vertonung-projekt-leiste">
        <button
          type="button"
          className="knopf leise vertonung-projekt-schritt"
          disabled={projektIndex === 0 || gesperrt}
          onClick={() => wechsleProjekt(projektIndex - 1)}
          aria-label={t('vertonung-projekt-zurueck')}
          title={t('vertonung-projekt-zurueck')}
        >
          ◀
        </button>
        <div className="vertonung-projekt-info">
          <input
            className="vertonung-projekt-name"
            value={aktuellesProjekt.name}
            onChange={(e) => benenneProjektUm(e.target.value)}
            disabled={gesperrt}
            aria-label={t('vertonung-projekt-name')}
          />
          <span className="vertonung-projekt-zaehler">
            {projektIndex + 1} / {projekte.length}
          </span>
        </div>
        <button
          type="button"
          className="knopf leise vertonung-projekt-schritt"
          disabled={projektIndex === projekte.length - 1 || gesperrt}
          onClick={() => wechsleProjekt(projektIndex + 1)}
          aria-label={t('vertonung-projekt-vor')}
          title={t('vertonung-projekt-vor')}
        >
          ▶
        </button>
        <button
          type="button"
          className="knopf leise"
          disabled={gesperrt}
          onClick={() => setProjektNeuOffen(true)}
          aria-label={t('vertonung-projekt-neu')}
          title={t('vertonung-projekt-neu')}
        >
          +
        </button>
        <button
          type="button"
          className="knopf leise loeschen-knopf"
          disabled={gesperrt}
          onClick={frageProjektLoeschen}
          aria-label={t('vertonung-projekt-loeschen')}
          title={t('vertonung-projekt-loeschen')}
        >
          ✕
        </button>
      </div>

      <div className="vertonung-leiste">
        {!nimmtAuf ? (
          <button
            type="button"
            className="knopf stark"
            disabled={startet || speicher === null || countdown !== null}
            onClick={klickAufnehmen}
            aria-label={t('vertonung-aufnehmen')}
          >
            ● {t('vertonung-aufnehmen')}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="knopf leise"
              onClick={schalteAufnahmePause}
              aria-label={pausiert ? t('vertonung-fortsetzen') : t('vertonung-pause')}
            >
              {pausiert ? t('vertonung-fortsetzen') : t('vertonung-pause')}
            </button>
            <button type="button" className="knopf stark" onClick={() => void beende()} aria-label={t('vertonung-stopp')}>
              ■ {t('vertonung-stopp')}
            </button>
            <meter className="vertonung-pegel" min={0} max={1} value={pegel} aria-label={t('vertonung-pegel')} />
            {!pausiert && <span className="vertonung-punkt" aria-label={t('vertonung-laeuft')} />}
          </>
        )}
      </div>
      {nimmtAuf && <p className="vertonung-tasten">{t('vertonung-tasten-hinweis')}</p>}

      {fehler !== '' && (
        <p className="vertonung-fehler" role="alert">
          {fehler}
        </p>
      )}
      {meldung !== '' && (
        <p className="vertonung-meldung" aria-live="polite">
          {meldung}
        </p>
      )}
      {hinweis !== '' && <p className="vertonung-leer">{hinweis}</p>}

      <h4>{t('vertonung-szenen-titel')}</h4>
      {szenen.length === 0 ? (
        <p className="vertonung-leer">{t('vertonung-szenen-leer')}</p>
      ) : (
        <ul className="vertonung-szenen">
          {szenen.map((s, i) => (
            <li key={s.id} data-an={gewaehlt === s.id ? 'ja' : 'nein'} onClick={() => setGewaehlt(s.id)}>
              <input
                className="vertonung-name"
                value={s.name}
                onChange={(e) => aendere(s.id, (alt) => ({ ...alt, name: e.target.value }))}
                onFocus={() => setGewaehlt(s.id)}
                aria-label={t('vertonung-szene-name')}
              />
              <span className="vertonung-dauer">{sekunden(s.dauerMs)}</span>
              <span className="vertonung-szenenknoepfe">
                <button
                  type="button"
                  className="knopf leise"
                  disabled={i === 0 || gesperrt}
                  onClick={() => verschiebe(s.id, -1)}
                  aria-label={t('vertonung-szene-hoch')}
                  title={t('vertonung-szene-hoch')}
                >
                  ▲
                </button>
                <button
                  type="button"
                  className="knopf leise"
                  disabled={i === szenen.length - 1 || gesperrt}
                  onClick={() => verschiebe(s.id, 1)}
                  aria-label={t('vertonung-szene-runter')}
                  title={t('vertonung-szene-runter')}
                >
                  ▼
                </button>
                <button
                  type="button"
                  className="knopf leise"
                  disabled={gesperrt}
                  onClick={() => setSzeneZumVerschieben(s)}
                  aria-label={t('vertonung-szene-verschieben')}
                  title={t('vertonung-szene-verschieben')}
                >
                  ⇄
                </button>
                <button
                  type="button"
                  className="knopf leise"
                  onClick={() => void exportiere([s], `${s.id}.zip`)}
                  aria-label={t('vertonung-szene-exportieren')}
                  title={t('vertonung-szene-exportieren')}
                >
                  ⤓
                </button>
                <button
                  type="button"
                  className="knopf leise loeschen-knopf"
                  disabled={gesperrt}
                  onClick={() => void loescheSzene(s.id)}
                  aria-label={t('vertonung-szene-loeschen')}
                  title={t('vertonung-szene-loeschen')}
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {szene && (
        <div className="vertonung-transport">
          <button
            type="button"
            className="knopf leise"
            disabled={gesperrt || szene.dauerMs === 0}
            onClick={schalteWiedergabe}
            aria-label={
              spieltGewaehlte && !spielPause ? t('vertonung-pause') : spielPause ? t('vertonung-fortsetzen') : t('vertonung-szene-abspielen')
            }
            title={
              spieltGewaehlte && !spielPause ? t('vertonung-pause') : spielPause ? t('vertonung-fortsetzen') : t('vertonung-szene-abspielen')
            }
          >
            {spieltGewaehlte && !spielPause ? '❚❚' : '▶'}
          </button>
          <input
            type="range"
            className="vertonung-zeitregler"
            min={0}
            max={Math.max(1, szene.dauerMs)}
            step={100}
            value={Math.min(zeit, szene.dauerMs)}
            disabled={gesperrt || szene.dauerMs === 0}
            onChange={(e) => suche(Number(e.target.value))}
            aria-label={t('vertonung-zeitleiste')}
          />
          <span className="vertonung-dauer">{sekunden(szene.dauerMs)}</span>
          {spieltGewaehlte && (
            <button
              type="button"
              className="knopf leise"
              onClick={halteAn}
              aria-label={t('vertonung-szene-anhalten')}
              title={t('vertonung-szene-anhalten')}
            >
              ■
            </button>
          )}
        </div>
      )}

      <div className="vertonung-aktionen">
        <button
          type="button"
          className="knopf"
          disabled={szenen.length === 0}
          onClick={() =>
            void exportiere(
              szenen,
              `${aktuellesProjekt.name.replace(/[^a-z0-9_-]/gi, '_') || 'vertonung'}.zip`
            )
          }
          aria-label={t('vertonung-alles-exportieren')}
        >
          {t('vertonung-alles-exportieren')}
        </button>
        <button
          type="button"
          className="knopf leise"
          disabled={gesperrt}
          onClick={() => zipEingabe.current?.click()}
          aria-label={t('vertonung-importieren')}
        >
          {t('vertonung-importieren')}
        </button>
        <input
          ref={zipEingabe}
          type="file"
          accept=".zip,application/zip"
          style={{ display: 'none' }}
          onChange={(e) => void importiere(e)}
        />
      </div>

      {szene && (
        <>
          <h4>{t('vertonung-medien-titel')}</h4>
          {szene.medien.length === 0 ? (
            <p className="vertonung-leer">{t('vertonung-medien-leer')}</p>
          ) : (
            <ul className="vertonung-medien">
              {szene.medien.map((m, i) => (
                <li key={medienSchluessel(m, i)} data-aus={m.abMs === undefined ? 'ja' : 'nein'}>
                  <span className="vertonung-datei" title={m.datei}>
                    {m.datei.slice(m.datei.lastIndexOf('/') + 1)}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    placeholder={t('vertonung-medien-von')}
                    value={m.abMs !== undefined ? m.abMs / 1000 : ''}
                    onChange={(ev) => {
                      const val = ev.target.value.trim();
                      const abMs =
                        val === '' || isNaN(Number(val)) ? undefined : Math.max(0, Math.round(Number(val) * 1000));
                      aendere(szene.id, (s) => ({
                        ...s,
                        medien: s.medien.map((item, j) => (j === i ? { ...item, abMs } : item)),
                      }));
                    }}
                    aria-label={t('vertonung-medien-startzeit')}
                    title={t('vertonung-medien-startzeit')}
                  />
                  <span className="vertonung-medien-trenner">–</span>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    placeholder={t('vertonung-medien-bis')}
                    value={m.bisMs !== undefined ? m.bisMs / 1000 : ''}
                    onChange={(ev) => {
                      const val = ev.target.value.trim();
                      const bisMs =
                        val === '' || isNaN(Number(val)) ? undefined : Math.max(0, Math.round(Number(val) * 1000));
                      aendere(szene.id, (s) => ({
                        ...s,
                        medien: s.medien.map((item, j) => (j === i ? { ...item, bisMs } : item)),
                      }));
                    }}
                    aria-label={t('vertonung-medien-stopzeit')}
                    title={t('vertonung-medien-stopzeit')}
                  />
                  <button
                    type="button"
                    className="knopf leise"
                    disabled={m.abMs === undefined && m.bisMs === undefined}
                    onClick={() => blendeAus(i)}
                    aria-label={t('vertonung-bild-ausblenden')}
                    title={t('vertonung-bild-ausblenden')}
                  >
                    ⊘
                  </button>
                  <button
                    type="button"
                    className="knopf leise"
                    onClick={() => dupliziere(i)}
                    aria-label={t('vertonung-bild-duplizieren')}
                    title={t('vertonung-bild-duplizieren')}
                  >
                    ⧉
                  </button>
                  <button
                    type="button"
                    className="knopf leise loeschen-knopf"
                    onClick={() => void loescheBild(i)}
                    aria-label={t('vertonung-medien-loeschen')}
                    title={t('vertonung-medien-loeschen')}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="knopf leise"
            onClick={() => bildEingabe.current?.click()}
            aria-label={t('vertonung-medien-hinzufuegen')}
          >
            {t('vertonung-medien-hinzufuegen')}
          </button>
          <input
            ref={bildEingabe}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => void fuegeBildEin(e)}
          />

          <h4>{t('vertonung-ereignisse-titel')}</h4>
          {szene.ereignisse.length === 0 ? (
            <p className="vertonung-leer">{t('vertonung-ereignisse-leer')}</p>
          ) : (
            <ul className="vertonung-ereignisse">
              {szene.ereignisse.map((e, i) => (
                <li key={`${e.ms}-${i}`} data-verloren={verloren.has(e.ms) ? 'ja' : 'nein'}>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={e.ms / 1000}
                    onChange={(ev) =>
                      aendere(szene.id, (s) => ({
                        ...s,
                        ereignisse: s.ereignisse.map((x, j) =>
                          j === i ? { ...x, ms: Math.max(0, Math.round(Number(ev.target.value) * 1000)) } : x
                        ),
                      }))
                    }
                    aria-label={t('vertonung-ereignis-zeit')}
                  />
                  <span className="vertonung-art">{e.art}</span>
                  <span className="vertonung-beschriftung" title={e.ziel ?? ''}>
                    {e.beschriftung ?? e.hash ?? String(e.rollenY ?? '')}
                  </span>
                  {e.wert !== undefined && (
                    <input
                      className="vertonung-wert"
                      value={e.wert}
                      onChange={(ev) =>
                        aendere(szene.id, (s) => ({
                          ...s,
                          ereignisse: s.ereignisse.map((x, j) => (j === i ? { ...x, wert: ev.target.value } : x)),
                        }))
                      }
                      aria-label={t('vertonung-ereignis-wert')}
                    />
                  )}
                  {verloren.has(e.ms) && <span className="vertonung-verloren">{t('vertonung-ereignis-verloren')}</span>}
                  <button
                    type="button"
                    className="knopf leise loeschen-knopf"
                    onClick={() =>
                      aendere(szene.id, (s) => ({ ...s, ereignisse: s.ereignisse.filter((_, j) => j !== i) }))
                    }
                    aria-label={t('vertonung-ereignis-loeschen')}
                    title={t('vertonung-ereignis-loeschen')}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {wahlOffen && (
        <div className="vertonung-wahl-overlay" onClick={() => setWahlOffen(false)}>
          <div
            className="vertonung-wahl-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={t('vertonung-wahl-titel')}
          >
            <div className="vertonung-wahl-kopf">
              <h3>{t('vertonung-wahl-titel')}</h3>
              <button
                type="button"
                className="vertonung-schliessen"
                onClick={() => setWahlOffen(false)}
                aria-label={t('schliessen')}
                title={t('schliessen')}
              >
                ✕
              </button>
            </div>
            <div className="vertonung-wahl-knoepfe">
              <button
                type="button"
                className="knopf stark"
                onClick={() => {
                  setWahlOffen(false);
                  starteCountdown(undefined);
                }}
                aria-label={t('vertonung-wahl-neu')}
              >
                ● {t('vertonung-wahl-neu')}
              </button>
              <button
                type="button"
                className="knopf"
                onClick={() => {
                  setWahlOffen(false);
                  const zielId = gewaehlt ?? szenen[0]?.id;
                  starteCountdown(zielId);
                }}
                aria-label={t('vertonung-wahl-ton-ueberschreiben')}
              >
                ⟳ {t('vertonung-wahl-ton-ueberschreiben')}
              </button>
            </div>
            <div className="vertonung-wahl-fuss">
              <button
                type="button"
                className="knopf leise"
                onClick={() => setWahlOffen(false)}
                aria-label={t('vertonung-abbrechen')}
              >
                {t('vertonung-abbrechen')}
              </button>
            </div>
          </div>
        </div>
      )}

      {countdown !== null && (
        <div className="vertonung-countdown-overlay" role="dialog" aria-live="assertive" aria-label="Countdown">
          <div className="vertonung-countdown-kasten">
            <div key={String(countdown)} className="vertonung-countdown-zahl">
              {countdown === 'los' ? t('vertonung-countdown-los') : countdown}
            </div>
            <button
              type="button"
              className="knopf leise"
              onClick={brichCountdownAb}
              aria-label={t('vertonung-abbrechen')}
            >
              {t('vertonung-abbrechen')}
            </button>
          </div>
        </div>
      )}

      {szeneZumVerschieben && (
        <div className="vertonung-wahl-overlay" onClick={() => setSzeneZumVerschieben(null)}>
          <div
            className="vertonung-wahl-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={t('vertonung-verschieben-titel')}
          >
            <div className="vertonung-wahl-kopf">
              <h3>{t('vertonung-verschieben-titel')}</h3>
              <button
                type="button"
                className="vertonung-schliessen"
                onClick={() => setSzeneZumVerschieben(null)}
                aria-label={t('schliessen')}
                title={t('schliessen')}
              >
                ✕
              </button>
            </div>
            <p className="vertonung-verschieben-intro">
              {tf('vertonung-verschieben-intro', { name: szeneZumVerschieben.name })}
            </p>
            <div className="vertonung-wahl-knoepfe">
              {projekte.filter((_, idx) => idx !== projektIndex).length === 0 ? (
                <p className="vertonung-leer">{t('vertonung-verschieben-keine-anderen')}</p>
              ) : (
                projekte.map((p, idx) => {
                  if (idx === projektIndex) return null;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="knopf"
                      onClick={() => verschiebeSzeneInProjekt(szeneZumVerschieben, p.id)}
                    >
                      📁 {p.name} ({p.szenen.length} {p.szenen.length === 1 ? 'Szene' : 'Szenen'})
                    </button>
                  );
                })
              )}
            </div>
            <div className="vertonung-wahl-fuss">
              <button
                type="button"
                className="knopf leise"
                onClick={() => setSzeneZumVerschieben(null)}
                aria-label={t('vertonung-abbrechen')}
              >
                {t('vertonung-abbrechen')}
              </button>
            </div>
          </div>
        </div>
      )}

      {projektNeuOffen && (
        <div className="vertonung-wahl-overlay" onClick={() => setProjektNeuOffen(false)}>
          <div
            className="vertonung-wahl-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={t('vertonung-projekt-neu-titel')}
          >
            <div className="vertonung-wahl-kopf">
              <h3>{t('vertonung-projekt-neu-titel')}</h3>
              <button
                type="button"
                className="vertonung-schliessen"
                onClick={() => setProjektNeuOffen(false)}
                aria-label={t('schliessen')}
                title={t('schliessen')}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--weich)', lineHeight: 1.4 }}>
              {t('vertonung-projekt-neu-hinweis')}
            </p>
            <div className="vertonung-wahl-knoepfe">
              <button
                type="button"
                className="knopf stark"
                onClick={() => {
                  setProjektNeuOffen(false);
                  fuegeProjektHinzu();
                }}
                aria-label={t('vertonung-projekt-neu-bestaetigen')}
              >
                + {t('vertonung-projekt-neu-bestaetigen')}
              </button>
              <button
                type="button"
                className="knopf leise"
                onClick={() => setProjektNeuOffen(false)}
                aria-label={t('vertonung-abbrechen')}
              >
                {t('vertonung-abbrechen')}
              </button>
            </div>
          </div>
        </div>
      )}

      {projektLoeschenModus === 'abfrage' && (
        <div className="vertonung-wahl-overlay" onClick={() => setProjektLoeschenModus(null)}>
          <div
            className="vertonung-wahl-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={t('vertonung-projekt-loeschen')}
          >
            <div className="vertonung-wahl-kopf">
              <h3>{tf('vertonung-projekt-loeschen-titel', { name: aktuellesProjekt.name })}</h3>
              <button
                type="button"
                className="vertonung-schliessen"
                onClick={() => setProjektLoeschenModus(null)}
                aria-label={t('schliessen')}
                title={t('schliessen')}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--weich)', lineHeight: 1.4 }}>
              {tf('vertonung-projekt-loeschen-hinweis', {
                name: aktuellesProjekt.name,
                n: aktuellesProjekt.szenen.length,
              })}
            </p>
            <div className="vertonung-wahl-knoepfe">
              <button
                type="button"
                className="knopf loeschen-knopf stark"
                onClick={() => setProjektLoeschenModus('bestaetigung')}
                aria-label={t('vertonung-projekt-loeschen-ja')}
              >
                {t('vertonung-projekt-loeschen-ja')}
              </button>
              <button
                type="button"
                className="knopf"
                disabled={aktuellesProjekt.szenen.length === 0}
                onClick={async () => {
                  await exportiere(
                    aktuellesProjekt.szenen,
                    `${aktuellesProjekt.name.replace(/[^a-z0-9_-]/gi, '_') || 'projekt'}.zip`
                  );
                  setProjektLoeschenModus('bestaetigung');
                }}
                aria-label={t('vertonung-projekt-loeschen-exportieren')}
              >
                ⤓ {t('vertonung-projekt-loeschen-exportieren')}
              </button>
              <button
                type="button"
                className="knopf leise"
                onClick={() => setProjektLoeschenModus(null)}
                aria-label={t('vertonung-abbrechen')}
              >
                {t('vertonung-abbrechen')}
              </button>
            </div>
          </div>
        </div>
      )}

      {projektLoeschenModus === 'bestaetigung' && (
        <div className="vertonung-wahl-overlay" onClick={() => setProjektLoeschenModus(null)}>
          <div
            className="vertonung-wahl-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={t('vertonung-projekt-loeschen-warnung')}
          >
            <div className="vertonung-wahl-kopf">
              <h3 style={{ color: 'var(--alarm)' }}>⚠️ {t('vertonung-projekt-loeschen-warnung')}</h3>
              <button
                type="button"
                className="vertonung-schliessen"
                onClick={() => setProjektLoeschenModus(null)}
                aria-label={t('schliessen')}
                title={t('schliessen')}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--hell)', lineHeight: 1.4 }}>
              {tf('vertonung-projekt-loeschen-hinweis', {
                name: aktuellesProjekt.name,
                n: aktuellesProjekt.szenen.length,
              })}
            </p>
            <div className="vertonung-wahl-knoepfe">
              <button
                type="button"
                className="knopf loeschen-knopf stark"
                onClick={() => void loescheAktuellesProjekt()}
                aria-label={t('vertonung-projekt-loeschen-endgueltig')}
              >
                ✕ {t('vertonung-projekt-loeschen-endgueltig')}
              </button>
              <button
                type="button"
                className="knopf leise"
                onClick={() => setProjektLoeschenModus(null)}
                aria-label={t('vertonung-abbrechen')}
              >
                {t('vertonung-abbrechen')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
