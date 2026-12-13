/*
 * Zu einer anderen Übung springen, ohne die Seite neu zu laden — per
 * pushState + synthetischem hashchange, damit useHashRoute() reagiert.
 * Genutzt von den Pfeilen im Kopf (Kopf.tsx) und vom Weiterspielen der
 * Tonspur über eine Übungsgrenze hinweg (TonLeiste.tsx).
 */
export function navigiereZuPfad(pfad: string): void {
  if (window.location.hash !== pfad) {
    window.history.pushState(null, '', pfad);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
}

export function navigiereZuUebung(zielUebung: string): void {
  navigiereZuPfad(`#/${zielUebung}`);
}

/* Die Id der nächsten Übung in der Kette, oder undefined am Ende. */
export function naechsteUebungId(
  kette: { uebung?: string }[],
  aktuelleId: string
): string | undefined {
  const portiert = kette.filter((k) => k.uebung !== undefined);
  const index = portiert.findIndex((k) => k.uebung === aktuelleId);
  return index !== -1 && index < portiert.length - 1 ? portiert[index + 1].uebung : undefined;
}

/*
 * Merker für den Kettensprung über eine Übungsgrenze hinweg: springt
 * "Alles abspielen" zur nächsten Übung, soll die neue Seite im Schnellweg
 * bleiben, wenn die herkunfts-Übung im Schnellweg war — sonst startete sie
 * gründlich und die Kette riss nach deren erster Station ab. Einweg:
 * UebungsSeite liest den Merker beim Mounten (im useState-Startwert, also
 * vor allen Effekten) und verbraucht ihn; jeder andere Aufruf oder Sprung
 * lässt ihn auf aus. Nur der Übungssprung setzt ihn — der Stationssprung
 * (weiter) bleibt in derselben Seite, deren Wegwahl ohnehin hält.
 */
let ketteNimmtSchnellweg = false;

export function merkeKetteSchnellweg(): void {
  ketteNimmtSchnellweg = true;
}

export function nimmKetteSchnellweg(): boolean {
  const an = ketteNimmtSchnellweg;
  ketteNimmtSchnellweg = false;
  return an;
}
