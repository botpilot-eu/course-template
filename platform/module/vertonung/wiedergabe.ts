/*
 * Eine Szene abspielen — und zwar so, dass die Übung wirklich wieder bedient
 * wird: der Knopf, der in der Aufnahme gedrückt wurde, wird erneut gedrückt,
 * der Regler erneut geschoben. Kein Video, kein Standbild.
 *
 * Drei Dinge halten das zusammen:
 *
 * 1. Der Ausgangszustand (zustand.ts) versetzt die Station vor dem ersten Ton
 *    in genau die Lage, in der die Aufnahme begann.
 * 2. Der gesäte Zufall (zufall.ts) sorgt dafür, dass das Glücksrad auf
 *    dasselbe Wort dreht — sonst passt die gesprochene Erklärung nicht.
 * 3. Die Tonspur ist die Uhr, nicht performance.now(): jeder Rahmen liest
 *    audio.currentTime. So kann zwischen Wort und Klick keine Drift
 *    auflaufen, auch nicht nach einer Pause oder einem Ruckler.
 *
 * Was nicht gefunden wird, wird übersprungen und gemeldet — eine Wiedergabe
 * bricht nie ab, weil ein Knopf umbenannt wurde.
 */
import type { Ereignis, Medienmarke, Szene } from './typen';
import { entpackeBahn, faellig, medienBei, skaliere, sortiere, zeigerBei, type Punkt } from './zeitachse';
import { finde } from './ziel';
import { baueAus, baueEin } from './zufall';
import { stelleHer } from './zustand';

export interface WiedergabeOptionen {
  szene: Szene;
  /* Object-URL der Tonspur; fehlt sie, läuft die Szene stumm nach der Uhr. */
  tonUrl?: string;
  /* Ab wo die Szene beginnen soll (Zeitregler). Die Ereignisse davor werden
   * ohne Animation nachgefahren, damit die Station richtig dasteht. */
  abMs?: number;
  beiZeit?: (ms: number) => void;
  beiZeiger?: (p: Punkt | null) => void;
  beiMedium?: (m: Medienmarke | undefined) => void;
  /* Ein Klick wurde gerade ausgelöst — die Bühne zeigt dafür kurz einen Ring,
   * sonst sieht man dem fahrenden Zeiger nicht an, wann er gedrückt hat. */
  beiKlick?: () => void;
  beiVerlust?: (e: Ereignis) => void;
  beiEnde?: () => void;
  jetzt?: () => number;
}

export interface Wiedergabe {
  halteAn(): void;
  laeuft(): boolean;
  pausiert(): boolean;
  pausiere(): void;
  setzeFort(): void;
  /* Zielzeit in Millisekunden; wird auf [0, dauerMs] geklemmt. */
  springe(ms: number): void;
}

function rahmen(): Promise<void> {
  return new Promise((weiter) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => weiter());
    else setTimeout(weiter, 16);
  });
}

function warte(ms: number): Promise<void> {
  return new Promise((weiter) => setTimeout(weiter, ms));
}

/* React merkt eine Wertänderung nur, wenn sie durch den nativen Setter geht —
 * ein schlichtes el.value = x umgeht den Zustandsabgleich und der Regler
 * springt beim nächsten Rendern zurück. */
function setzeWert(el: Element, wert: string): void {
  const prototyp =
    el instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : el instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : null;
  if (!prototyp) return;
  const setzer = Object.getOwnPropertyDescriptor(prototyp, 'value')?.set;
  if (setzer) setzer.call(el, wert);
  else (el as HTMLInputElement).value = wert;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

/* Liefert false, wenn das Ziel nicht mehr da ist. */
export function wendeAn(e: Ereignis): boolean {
  if (e.art === 'rollen') {
    window.scrollTo({ top: e.rollenY ?? 0 });
    return true;
  }
  if (e.art === 'sprung') {
    /* Der Vortragende hat die Adresszeile benutzt; das hat auch bei der
     * Aufnahme die Station neu aufgebaut. Getreu nachspielen. */
    if (e.hash && window.location.hash !== e.hash) window.location.hash = e.hash;
    return true;
  }

  const el = finde(e);
  if (!el) return false;

  if (e.art === 'wert' && e.wert !== undefined) {
    setzeWert(el, e.wert);
    return true;
  }
  if (typeof (el as HTMLElement).click === 'function') {
    (el as HTMLElement).click();
    return true;
  }
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  return true;
}

export function starteWiedergabe(o: WiedergabeOptionen): Wiedergabe {
  const jetzt = o.jetzt ?? (() => performance.now());
  const ereignisse = sortiere(o.szene.ereignisse);
  const bahn = entpackeBahn(o.szene.zeiger);
  const aufnahmefenster = o.szene.start.fenster;

  let lebt = true;
  let letzteMs = -1;
  let ton: HTMLAudioElement | null = null;
  let uhrAb = 0;
  let angeforderterRahmen = 0;
  let angehalten = false;
  /* Während eines Sprungs darf die Schleife nicht dazwischenfunken: sie
   * würde dieselben Ereignisse ein zweites Mal anwenden. */
  let sucheLaeuft = false;

  /*
   * Wird der Reiter verdeckt, hält der Browser requestAnimationFrame an — die
   * Ereignisse und der Zeiger stehen dann still, der Ton liefe aber weiter und
   * käme beim Zurückkommen um Minuten voraus. Also den Ton mit anhalten:
   * Bild und Ton bleiben zusammen, egal wie lange jemand wegschaut.
   */
  const aufSichtbarkeit = () => {
    if (!lebt || !ton || angehalten) return;
    if (document.visibilityState === 'hidden') ton.pause();
    else void ton.play().catch(() => undefined);
  };

  const ende = () => {
    if (!lebt) return;
    lebt = false;
    document.removeEventListener('visibilitychange', aufSichtbarkeit);
    if (angeforderterRahmen && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(angeforderterRahmen);
    if (ton) {
      ton.pause();
      ton.src = '';
      ton = null;
    }
    baueAus();
    o.beiZeiger?.(null);
    o.beiMedium?.(undefined);
    o.beiEnde?.();
  };

  const planeRahmen = () => {
    angeforderterRahmen = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(schritt) : 0;
    if (!angeforderterRahmen) setTimeout(schritt, 16);
  };

  /* Was zu einer Zeit zu sehen ist — auch beim Springen im Stillstand nötig,
   * damit der Zeiger und die Folie sofort an der neuen Stelle stehen.
   *
   * Die Folie wird vor dem Zeiger gemeldet: der Empfänger baut aus beidem ein
   * Bild, und meldete man sie danach, hinkte sie einen Rahmen hinterher —
   * unsichtbar bei 60 Bildern je Sekunde, sichtbar überall dort, wo der
   * Browser die Rahmen drosselt. */
  const male = (ms: number) => {
    o.beiMedium?.(medienBei(o.szene.medien, ms));
    const p = zeigerBei(bahn, o.szene.zeiger.abstandMs, ms, o.szene.zeiger.abMs ?? 0);
    o.beiZeiger?.(
      p ? skaliere(p, aufnahmefenster, { breite: window.innerWidth, hoehe: window.innerHeight }) : null
    );
    o.beiZeit?.(ms);
  };

  const schritt = () => {
    if (!lebt) return;
    if (sucheLaeuft) {
      planeRahmen();
      return;
    }
    /* Im Stillstand bleibt die Uhr auf dem zuletzt erreichten Wert — beim Ton
     * ohnehin (currentTime steht still), ohne Ton hält letzteMs sie fest. */
    const ms = angehalten ? Math.max(0, letzteMs) : ton ? ton.currentTime * 1000 : jetzt() - uhrAb;

    if (!angehalten) {
      for (const e of faellig(ereignisse, letzteMs, ms)) {
        if (!wendeAn(e)) o.beiVerlust?.(e);
        else if (e.art === 'klick') o.beiKlick?.();
      }
      letzteMs = ms;
    }

    male(ms);

    if (!angehalten && ms >= o.szene.dauerMs && (!ton || ton.ended || ton.paused)) {
      ende();
      return;
    }
    planeRahmen();
  };

  void (async () => {
    const hashGewechselt = stelleHer(o.szene.start);
    baueEin(o.szene.start.seed);
    /* Nach einem Hash-Wechsel baut App.tsx die Übungsseite neu auf. Erst
     * danach gibt es die Knöpfe, auf die die Szene klicken will. */
    await rahmen();
    await rahmen();
    if (hashGewechselt) await warte(80);
    if (!lebt) return;

    if (o.tonUrl) {
      ton = new Audio(o.tonUrl);
      ton.onended = () => ende();
      try {
        await ton.play();
      } catch {
        /* Autoplay verweigert oder kein Audio in dieser Umgebung — dann
         * läuft die Szene stumm nach der Uhr weiter, statt gar nicht. */
        ton = null;
      }
    }
    const ab = Math.max(0, Math.min(o.abMs ?? 0, o.szene.dauerMs));
    if (ab > 0) {
      for (const e of faellig(ereignisse, letzteMs, ab)) {
        if (!wendeAn(e)) o.beiVerlust?.(e);
      }
      letzteMs = ab;
      if (ton) ton.currentTime = ab / 1000;
    }

    document.addEventListener('visibilitychange', aufSichtbarkeit);
    uhrAb = jetzt() - ab;
    schritt();
  })();

  /*
   * Springen im Zeitregler. Rückwärts kann die App nicht — eine Station macht
   * einen Klick nicht rückgängig. Also wird für einen Rücksprung der
   * Ausgangszustand wiederhergestellt und alles bis zur Zielzeit ohne
   * Animation nachgefahren; vorwärts genügt es, die übersprungenen Ereignisse
   * der Reihe nach anzuwenden.
   */
  const springe = async (zielMs: number) => {
    if (!lebt || sucheLaeuft) return;
    const ziel = Math.max(0, Math.min(zielMs, o.szene.dauerMs));
    sucheLaeuft = true;
    try {
      if (ziel < letzteMs) {
        const gewechselt = stelleHer(o.szene.start);
        baueEin(o.szene.start.seed);
        letzteMs = -1;
        await rahmen();
        await rahmen();
        if (gewechselt) await warte(80);
        if (!lebt) return;
      }
      for (const e of faellig(ereignisse, letzteMs, ziel)) {
        if (!wendeAn(e)) o.beiVerlust?.(e);
      }
      letzteMs = ziel;
      if (ton) ton.currentTime = ziel / 1000;
      else uhrAb = jetzt() - ziel;
      male(ziel);
    } finally {
      sucheLaeuft = false;
    }
  };

  return {
    halteAn: ende,
    laeuft: () => lebt,
    pausiert: () => angehalten,
    pausiere() {
      if (!lebt || angehalten) return;
      angehalten = true;
      ton?.pause();
    },
    setzeFort() {
      if (!lebt || !angehalten) return;
      angehalten = false;
      if (ton) void ton.play().catch(() => undefined);
      else uhrAb = jetzt() - Math.max(0, letzteMs);
    },
    springe: (ms: number) => void springe(ms),
  };
}
