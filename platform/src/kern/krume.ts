/*
 * „Wo bin ich gerade?" — aus dem gerenderten DOM gelesen, nicht aus dem
 * React-Zustand. Beides brauchen Module, die neben der Übungsseite stehen
 * und keinen Zugriff auf deren Zustand haben (Feedback-Pins, Chat-Kontext).
 *
 * Stand bis zur Plattform-Extraktion in feedback.ts, siehe kern/ziel.ts für
 * den Grund des Umzugs. Die Selektoren beschreiben den Rahmen der Plattform
 * (.reiter, .kapitelmarke, .zi), nicht eine bestimmte Übung.
 */

/* Übungs-Id der aktuellen Seite (z. B. "A"), oder undefined außerhalb einer
 * Übungsseite. Eigene Funktion, weil auch chat/kontext.ts sie braucht, um
 * den passenden chatsystem.md-Abschnitt nachzuschlagen. */
export function leseAktuelleUebungId(): string | undefined {
  return document.querySelector('[data-uebung]')?.getAttribute('data-uebung')?.trim() || undefined;
}

/* Krume zur aktuellen Station, z. B. „A › 1 Die Kandidatenliste" oder „B › I › 2 …". */
export function leseTabKrume(): string {
  const uebung = leseAktuelleUebungId();
  if (!uebung) return '';
  const teile = [uebung];
  const tab =
    document.querySelector('.reiter [data-spur-nr][data-an="ja"]') ??
    document.querySelector('.reiter [data-an="ja"]');
  const reihe = tab?.closest('.kapitelreihe');
  const kapitel =
    reihe?.querySelector('.kapitelmarke')?.getAttribute('data-kapitel')?.trim() ||
    document.querySelector('.kapitelmarke[data-an="ja"]')?.getAttribute('data-kapitel')?.trim();
  if (kapitel) teile.push(kapitel);
  if (tab) {
    const zi = tab.querySelector('.zi')?.textContent?.trim() ?? '';
    const rest = [...tab.childNodes]
      .filter((n) => !(n instanceof Element && n.classList.contains('zi')))
      .map((n) => n.textContent ?? '')
      .join('')
      .replace(/[✓🔒]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const beschriftung = [zi, rest].filter(Boolean).join(' ');
    if (beschriftung) teile.push(beschriftung);
  }
  return teile.join(' › ');
}
