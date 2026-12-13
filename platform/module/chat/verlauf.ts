/*
 * Reine Formatierung des Gesprächsverlaufs als Markdown, für den
 * "Verlauf exportieren"-Knopf. Kein DOM-Zugriff, direkt testbar.
 */
import type { Nachricht } from './typen';

const UEBERSCHRIFT: Record<Nachricht['rolle'], string> = {
  system: 'System',
  user: 'Du',
  assistant: 'Assistent',
};

export function alsMarkdown(nachrichten: Nachricht[], krume?: string): string {
  const kopf = ['# Chat', krume ? `_${krume}_` : undefined, ''].filter((z): z is string => z !== undefined);
  if (nachrichten.length === 0) {
    return [...kopf, '_Noch keine Nachrichten._', ''].join('\n');
  }
  const abschnitte = nachrichten
    .filter((n) => n.rolle !== 'system')
    .map((n) => `## ${UEBERSCHRIFT[n.rolle]}\n\n${n.inhalt}`);
  return [...kopf, ...abschnitte, ''].join('\n\n');
}
