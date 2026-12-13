/*
 * Übungsseite — setzt den pädagogischen Rahmen zusammen:
 * Kopf (mit Wegwahl), Reiterleiste (in Kapitel-Reihen
 * gruppiert), je Station Auftragsband + Arbeitsbereich, dazu Kapitelseite,
 * Buch-Overlay und Fuß.
 *
 * Hier lebt auch die Verdrahtung von Fortschritt und Gating:
 * Custom-Bausteine melden Signale -> Aufträge haken ab -> Station
 * erledigt -> nächste Station erreichbar (Gründlich-Modus).
 */
import { useEffect, useMemo, useState } from 'react';
import type { Uebung } from '../inhalt/schema';
import {
  auftragsSignal,
  ladeFortschritt,
  maxErreichbar,
  speichereFortschritt,
  tabErledigt,
  tabFrei,
  type Fortschritt,
} from '../zustand/fortschritt';
import { StationProvider, type StationApi } from '../zustand/StationContext';
import { Kopf } from '../rahmen/Kopf';
import { Wegwahl } from '../rahmen/Wegwahl';
import { Reiter, type ReiterEintrag, type ReiterReihe } from '../rahmen/Reiter';
import { Auftragsband } from '../rahmen/Auftragsband';
import { Werk } from '../rahmen/Werk';
import { Buch } from '../rahmen/Buch';
import { Kapitelseite } from '../rahmen/Kapitelseite';
import { Sortierbrett } from '../rahmen/Sortierbrett';
import { EinstellungenDialog } from '../rahmen/EinstellungenDialog';
import { Fuss } from '../rahmen/Fuss';
import { t } from '../texte';
import { pfadZuKapitel, pfadZuUebung } from '../useHashRoute';
import { inhalt } from '../inhalt/lade';
import { merkeKetteSchnellweg, naechsteUebungId, navigiereZuUebung, nimmKetteSchnellweg } from '../kern/navigiere';
import { meldeUebungErledigt } from '../kern/erledigt';

/* 'kapitel' trägt die Nr., damit Reiter/Kapitelseite wissen, welches Kapitel
 * gerade offen ist. 'sort' ist das Sortierbrett. In beiden Fällen bleibt die
 * Reiterleiste sichtbar, damit man in eine andere Station springen kann. */
type Ansicht = { art: 'uebung' } | { art: 'sort' } | { art: 'kapitel'; nr: string };

export function UebungsSeite({
  uebung,
  uebungsDir,
  startNr,
  startKapitel,
}: {
  uebung: Uebung;
  uebungsDir: string;
  startNr?: number;
  startKapitel?: string;
}) {
  const stationen = useMemo(() => [...uebung.stationen].sort((a, b) => a.nr - b.nr), [uebung.stationen]);

  const [fortschritt, setFortschritt] = useState<Fortschritt>(() => ladeFortschritt(uebung.id));
  /* Der Kettensprung nimmt den Schnellweg mit (siehe nimmKetteSchnellweg);
   * sonst startet jede Übung gründlich. */
  const [gruendlich, setGruendlich] = useState(() => !nimmKetteSchnellweg());
  /* Ein Direktlink (#/A/3) schaltet seine Station frei — Kurs-Links dürfen
   * auf konkrete Stationen zeigen; das Gating gilt ab dort beim Weiterklicken. */
  const [frei, setFrei] = useState<ReadonlySet<number>>(() => new Set(startNr !== undefined ? [startNr] : []));
  const [buchOffen, setBuchOffen] = useState(false);
  const [einstellungenOffen, setEinstellungenOffen] = useState(false);
  /* Ein geteilter Link (#/A/kapitel-I) öffnet die Kapitelseite direkt. */
  const [ansicht, setAnsicht] = useState<Ansicht>(() =>
    startKapitel !== undefined && uebung.kapitel.some((k) => k.nr === startKapitel)
      ? { art: 'kapitel', nr: startKapitel }
      : { art: 'uebung' }
  );

  const signaleVon = (dir: string): ReadonlySet<string> => new Set(fortschritt[dir] ?? []);
  const erledigtDir = (dir: string): boolean => tabErledigt(uebung.tabs[dir], signaleVon(dir));
  const max = maxErreichbar(stationen, erledigtDir);

  const [st, setSt] = useState<number>(() => {
    if (startNr !== undefined && stationen.some((s) => s.nr === startNr)) return startNr;
    const erste = stationen.find((s) => s.dir !== undefined);
    return erste ? erste.nr : stationen[0].nr;
  });

  const aktiv = stationen.find((s) => s.nr === st) ?? stationen[0];

  const gehe = (nr: number) => {
    setSt(nr);
    setAnsicht({ art: 'uebung' });
  };

  /* Adresszeile = aktiver Tab (`#/A/3`), ohne hashchange — sonst remountet
   * App.tsx und der Stationszustand ginge verloren. */
  useEffect(() => {
    if (ansicht.art !== 'uebung') return;
    const soll = pfadZuUebung(uebung.id, st);
    if (window.location.hash !== soll) window.history.replaceState(null, '', soll);
  }, [ansicht, st, uebung.id]);

  const weiter = () => {
    const dahinter = stationen.filter((s) => s.nr > st);
    if (dahinter.length > 0) gehe(dahinter[0].nr);
  };

  /* Alle portierten Stationen erledigt -> "Übung fertig" melden (siehe
   * kern/erledigt.ts). Feuert bei jeder Fortschrittsänderung erneut; wer
   * zuhört (die Datenspende-Einladung), sorgt selbst dafür, nicht mehrfach
   * je Sitzung zu erscheinen. */
  useEffect(() => {
    const portiert = stationen.filter((s) => s.dir !== undefined);
    if (portiert.length > 0 && portiert.every((s) => erledigtDir(s.dir!))) {
      meldeUebungErledigt(uebung.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fortschritt, stationen, uebung.id]);

  /*
   * Wohin "Alles abspielen" (TonLeiste.tsx) geht, wenn die aktuelle Station
   * ihre letzte Tonspur gespielt hat. Im Gründlich-Weg bleibt es immer
   * stehen (so gefordert); im Schnellweg geht es zur unmittelbar nächsten
   * *portierten* Station (kein Sprung über eine geplante Lücke hinweg —
   * weiter() selbst prüft das nicht), sonst zur nächsten Übung der Kette,
   * sonst bleibt es am Ende der Kette stehen. Über die Übungsgrenze hinweg
   * nimmt es den Schnellweg mit (merkeKetteSchnellweg), damit die neue
   * Seite im selben Weg weiterläuft und die Kette nicht abreißt.
   */
  const unmittelbarNaechste = stationen.find((s) => s.nr > st);
  const naechsteUebung = naechsteUebungId(inhalt.uebersicht.kette, uebung.id);
  const naechsterAudioSchritt = gruendlich
    ? undefined
    : unmittelbarNaechste?.dir !== undefined
      ? weiter
      : naechsteUebung !== undefined
        ? () => {
            merkeKetteSchnellweg();
            navigiereZuUebung(naechsteUebung);
          }
        : undefined;

  const aufZiel = (ziel: string) => {
    if (ziel === 'buch') {
      setBuchOffen(true);
      return;
    }
    if (ziel === 'sortierbrett') {
      setAnsicht({ art: 'sort' });
      return;
    }
    const kapitelTreffer = ziel.match(/^kapitel-(.+)$/);
    if (kapitelTreffer) {
      const nr = kapitelTreffer[1];
      if (!uebung.kapitel.some((k) => k.nr === nr)) return;
      setAnsicht({ art: 'kapitel', nr });
      /* Nur die Adresszeile mitziehen (teilbar) — kein hashchange, sonst würde
       * App.tsx neu mounten und die aktuelle Station (st) verlieren. */
      window.history.replaceState(null, '', pfadZuKapitel(uebung.id, nr));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const m = ziel.match(/^station-(\d+)$/);
    if (m) {
      const nr = Number(m[1]);
      setFrei((f) => new Set([...f, nr]));
      gehe(nr);
    }
  };

  const verlasseKapitel = () => {
    setAnsicht({ art: 'uebung' });
    window.history.replaceState(null, '', pfadZuUebung(uebung.id, st));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const eintraege: ReiterEintrag[] = stationen.map((s) => {
    const name = s.dir !== undefined ? uebung.tabs[s.dir].name : (s.geplant ?? '');
    const geplant = s.dir === undefined;
    const labor = s.dir !== undefined && s.dir.toLowerCase().includes('freies-labor');
    const freiJetzt = !geplant && tabFrei(s.nr, gruendlich, max, frei, labor);
    const haken = s.dir !== undefined && erledigtDir(s.dir);
    return {
      nr: s.nr,
      name,
      frei: freiJetzt,
      haken,
      /* Erledigt schlägt gesperrt: ein Häkchen neben einem Schloss widerspricht sich. */
      schloss: !freiJetzt && !haken,
      blass: !gruendlich && s.dir !== undefined && uebung.tabs[s.dir].opt,
      anhang: false, // wird unten beim Gruppieren in Kapitel-Reihen gesetzt
    };
  });

  /* Stationen zu Kapitel-Reihen gruppieren (stationen und eintraege sind
   * gleich lang und gleich sortiert — 1:1 aus derselben Map gebaut).
   * Kapitellose Stationen hängen als "Anhang" an die letzte Reihe; hat eine
   * Übung gar keine Kapitel, bleibt es bei genau einer namenlosen Reihe. */
  const reihen: ReiterReihe[] = [];
  stationen.forEach((s, i) => {
    const eintrag = eintraege[i];
    if (s.kapitel === undefined) {
      if (reihen.length === 0) reihen.push({ eintraege: [] });
      const letzte = reihen[reihen.length - 1];
      letzte.eintraege.push({ ...eintrag, anhang: letzte.kapitel !== undefined });
      return;
    }
    const letzte = reihen[reihen.length - 1];
    if (letzte?.kapitel?.nr === s.kapitel) {
      letzte.eintraege.push(eintrag);
      return;
    }
    const kapitelInfo = uebung.kapitel.find((k) => k.nr === s.kapitel);
    reihen.push({ kapitel: kapitelInfo && { nr: kapitelInfo.nr, titel: kapitelInfo.titel }, eintraege: [eintrag] });
  });

  const aktivesKapitel = ansicht.art === 'kapitel' ? uebung.kapitel.find((k) => k.nr === ansicht.nr) : undefined;

  const melde = (dir: string) => (signal: string) => {
    const tab = uebung.tabs[dir];
    if (import.meta.env.DEV && !tab.auftraege.some((a) => a.signal === signal))
      console.warn(`Signal "${signal}" ist in keinem Auftrag von ${uebungsDir}/${dir} deklariert.`);
    setFortschritt((f) => {
      if ((f[dir] ?? []).includes(signal)) return f;
      const neu = { ...f, [dir]: [...(f[dir] ?? []), signal] };
      speichereFortschritt(uebung.id, neu);
      return neu;
    });
  };

  /* Nimmt ein Signal zurück, das an einem Schalterzustand hängt (siehe StationApi). */
  const widerrufe = (dir: string) => (signal: string) => {
    setFortschritt((f) => {
      const alt = f[dir] ?? [];
      if (!alt.includes(signal)) return f;
      const neu = { ...f, [dir]: alt.filter((s) => s !== signal) };
      speichereFortschritt(uebung.id, neu);
      return neu;
    });
  };

  const schalteSelbst = (dir: string) => (index: number) => {
    const signal = auftragsSignal(uebung.tabs[dir].auftraege[index], index);
    setFortschritt((f) => {
      const alt = f[dir] ?? [];
      const neu = { ...f, [dir]: alt.includes(signal) ? alt.filter((s) => s !== signal) : [...alt, signal] };
      speichereFortschritt(uebung.id, neu);
      return neu;
    });
  };

  const api: StationApi | null =
    aktiv.dir === undefined
      ? null
      : {
          tab: uebung.tabs[aktiv.dir],
          signale: signaleVon(aktiv.dir),
          erledigt: erledigtDir(aktiv.dir),
          gruendlich,
          melde: melde(aktiv.dir),
          widerrufe: widerrufe(aktiv.dir),
          schalteSelbst: schalteSelbst(aktiv.dir),
          weiter,
          aufZiel,
        };

  return (
    <div data-leit={uebung.leitfarbe} data-uebung={uebung.id}>
      <div className="show">
        <Kopf
          uebung={uebung}
          buch={
            uebung.buch === undefined
              ? undefined
              : (uebung.direkteinstieg.find((d) => d.ziel === 'buch') ?? {
                  knopf: t('hintergruende-lesen'),
                  emoji: '📖',
                  ziel: 'buch',
                })
          }
          aufBuch={uebung.buch !== undefined ? () => setBuchOffen(true) : undefined}
          aufEinstellungen={() => setEinstellungenOffen(true)}
        >
          <Wegwahl gruendlich={gruendlich} setzGruendlich={setGruendlich} />
        </Kopf>
        <Reiter
          uebungId={uebung.id}
          reihen={reihen}
          aktiv={ansicht.art === 'uebung' ? st : undefined}
          aufGehe={gehe}
          kapitelAktiv={ansicht.art === 'kapitel' ? ansicht.nr : undefined}
          aufKapitel={(nr) => aufZiel(`kapitel-${nr}`)}
          extra={
            uebung.sortierbrett !== undefined
              ? {
                  text: t('sortierbrett'),
                  aufKlick: () => aufZiel('sortierbrett'),
                  aktiv: ansicht.art === 'sort',
                }
              : undefined
          }
        />
        {ansicht.art === 'sort' && uebung.sortierbrett !== undefined ? (
          <Sortierbrett daten={uebung.sortierbrett} zurueck={() => setAnsicht({ art: 'uebung' })} />
        ) : ansicht.art === 'kapitel' && aktivesKapitel ? (
          <Kapitelseite kapitel={aktivesKapitel} zurueck={verlasseKapitel} />
        ) : api && aktiv.dir !== undefined ? (
          <StationProvider key={aktiv.dir} api={api} speicher={`${uebung.id}-${aktiv.dir}`}>
            <Auftragsband />
            <Werk tab={api.tab} uebungsDir={uebungsDir} naechsterSchritt={naechsterAudioSchritt} />
          </StationProvider>
        ) : (
          <div className="geplant-hinweis">
            <p>{t('geplant-hinweis')}</p>
          </div>
        )}
      </div>
      <Fuss
        fusszeile={uebung.fusszeile}
        aufBuch={uebung.buch !== undefined ? () => setBuchOffen(true) : undefined}
      />
      {buchOffen && uebung.buch !== undefined && <Buch inhalt={uebung.buch} zu={() => setBuchOffen(false)} />}
      {einstellungenOffen && <EinstellungenDialog zu={() => setEinstellungenOffen(false)} />}
    </div>
  );
}
