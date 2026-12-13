/*
 * Ein einziges <audio>-Objekt für die ganze App, außerhalb von React
 * gehalten (wie module/vertonung/wiedergabe.ts es für die Aufnahme-Wiedergabe
 * tut) — bewusst kein <audio>-Tag im Baum, sonst würde jeder Stations- oder
 * Übungswechsel (StationProvider bzw. UebungsSeite remounten mit key={dir}
 * bzw. neuer uebung-Prop) die Wiedergabe abreißen. So läuft ein Ton über
 * einen Stationswechsel hinweg einfach weiter; nur die Anzeige (TonLeiste)
 * baut sich neu auf und liest den aktuellen Stand hier ab.
 *
 * Zuständigkeit dieser Datei: Zustand des einen Tons plus der Liste der
 * ton:-Bausteine der *aktuellen* Station. Die Entscheidung, was nach dem
 * letzten Ton einer Station passiert (nächste Station, nächste Übung,
 * stehenbleiben), trifft nicht diese Datei — die kennt weder Routing noch
 * StationApi —, sondern rahmen/TonLeiste.tsx, das auf tonBeiEnde() hört.
 */

export interface TonEintrag {
  quelle: string;
  titel: string;
  dauer?: string;
}

export interface TonSnapshot {
  eintraege: TonEintrag[];
  index: number | null;
  spielend: boolean;
  position: number; // Sekunden
  dauer: number; // Sekunden, 0 solange unbekannt
  allesAbspielen: boolean;
}

const audio = typeof Audio !== 'undefined' ? new Audio() : undefined;

let snap: TonSnapshot = {
  eintraege: [],
  index: null,
  spielend: false,
  position: 0,
  dauer: 0,
  allesAbspielen: false,
};

/* Gesetzt unmittelbar bevor TonLeiste programmatisch zur nächsten Station
 * oder Übung navigiert (siehe merkeKettensprung()) — die dort neu
 * eintretende Station soll sofort weiterspielen statt nur vorzuwählen. */
let wartetAufKettensprung = false;

const hoerer = new Set<() => void>();
const endeHoerer = new Set<() => void>();

function emit(): void {
  for (const fn of hoerer) fn();
}

function setz(teil: Partial<TonSnapshot>): void {
  snap = { ...snap, ...teil };
  emit();
}

export function tonAbo(fn: () => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

export function tonSnapshot(): TonSnapshot {
  return snap;
}

/* Ruft fn nach jedem "ended" auf — der einzige Moment, in dem TonLeiste über
 * Stations-/Übungsgrenzen hinweg entscheiden muss, wie es weitergeht. */
export function tonBeiEnde(fn: () => void): () => void {
  endeHoerer.add(fn);
  return () => {
    endeHoerer.delete(fn);
  };
}

/*
 * Von TonLeiste beim Mounten (Stationswechsel) gerufen. Ohne bevorstehenden
 * Kettensprung: erster Eintrag vorgewählt, nichts spielt an (kein
 * ungefragtes Auto-Play beim normalen Aufruf einer Seite, und der Browser
 * würde es ohne Nutzergeste ohnehin verweigern) — läuft gerade etwas aus
 * einer anderen Station, wird es angehalten, denn es gehört nicht mehr zur
 * sichtbaren Seite. Mit bevorstehendem Kettensprung (Schnellweg-Fortspielen)
 * startet Eintrag 1 sofort, im selben Aufruf, der durch das vorherige
 * "ended" ausgelöst wurde — noch innerhalb derselben Nutzeraktion, die die
 * erste Wiedergabe gestartet hat.
 */
export function tonBetreteStation(eintraege: TonEintrag[]): void {
  const kettensprung = wartetAufKettensprung;
  wartetAufKettensprung = false;
  if (!kettensprung && audio && !audio.paused) audio.pause();
  setz({ eintraege, index: eintraege.length > 0 ? 0 : null, position: 0, dauer: 0 });
  if (eintraege.length === 0) return;
  if (kettensprung) {
    tonSpiele(0);
    return;
  }
  /* Lädt nur die Metadaten (Dauer) des vorgewählten ersten Eintrags vor,
   * ohne zu spielen — kein Verstoß gegen Autoplay-Regeln, da play() nicht
   * gerufen wird. */
  if (audio) {
    const url = neueAbsoluteUrl(eintraege[0].quelle);
    if (audio.src !== url) audio.src = eintraege[0].quelle;
  }
}

export function tonMerkeKettensprung(): void {
  wartetAufKettensprung = true;
}

function neueAbsoluteUrl(quelle: string): string {
  return new URL(quelle, window.location.href).href;
}

/* Spielt eintraege[index] — immer von vorn, auch wenn dieselbe Datei schon
 * (fertig) geladen war: ein Klick auf ein Icon soll die Datei "ab da noch
 * einmal" spielen, kein Fortsetzen an alter Stelle. */
export function tonSpiele(index: number): void {
  const eintrag = snap.eintraege[index];
  if (!eintrag || !audio) return;
  const url = neueAbsoluteUrl(eintrag.quelle);
  if (audio.src !== url) audio.src = eintrag.quelle;
  audio.currentTime = 0;
  setz({ index, position: 0 });
  void audio.play();
}

export function tonUmschalten(): void {
  if (!audio) return;
  if (snap.index === null && snap.eintraege.length > 0) {
    tonSpiele(0);
    return;
  }
  if (audio.paused) void audio.play();
  else audio.pause();
}

export function tonSetzeAllesAbspielen(wert: boolean): void {
  setz({ allesAbspielen: wert });
}

/* Nur für Tests: das eine <audio>-Element ist sonst nicht von außen
 * erreichbar (siehe Kopfkommentar — bewusst kein <audio>-Tag im Baum), Tests
 * müssen aber "ended"/"timeupdate" auf dem echten Element auslösen können. */
export function _tonAudioFuerTests(): HTMLAudioElement | undefined {
  return audio;
}

if (audio) {
  audio.addEventListener('play', () => setz({ spielend: true }));
  audio.addEventListener('pause', () => setz({ spielend: false }));
  audio.addEventListener('timeupdate', () => setz({ position: audio.currentTime, dauer: audio.duration || 0 }));
  audio.addEventListener('durationchange', () => setz({ dauer: audio.duration || 0 }));
  audio.addEventListener('ended', () => {
    setz({ spielend: false });
    for (const fn of endeHoerer) fn();
  });
}
