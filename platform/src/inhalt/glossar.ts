/*
 * glossar.md → Lookup-Tabelle. Schlüssel sind normalisierte Fettdruck-
 * Spannen (klein, ohne Leerzeichen) plus Aliase vor der Klammer und
 * um · / . Weiterer Fettdruck in der Erklärung wird extra-Schlüssel
 * auf dieselbe Erklärung. Späterer Eintrag überschreibt.
 */

export function normalisiereBegriff(s: string): string {
  return s.toLowerCase().replace(/\s+/g, '');
}

/* Aliase aus einem Fettdruck-Span: der ganze Text, der Teil vor '(' und
 * die Stücke links/rechts von · und / — aber nicht der Klammerinhalt. */
export function aliaseAus(fett: string): string[] {
  const aus: string[] = [];
  const nimm = (s: string) => {
    const t = s.trim();
    if (t) aus.push(t);
  };
  nimm(fett);
  const klammer = fett.indexOf('(');
  const haupt = (klammer >= 0 ? fett.slice(0, klammer) : fett).trim();
  if (haupt && haupt !== fett.trim()) nimm(haupt);
  for (const teil of haupt.split(/\s*[·/]\s*/)) nimm(teil);
  return aus;
}

const FETT = /\*{2,3}([^*]+)\*{2,3}/g;

export function parseGlossar(md: string): Record<string, string> {
  const map: Record<string, string> = {};
  const zeilen = md.replace(/\r\n/g, '\n').split('\n');
  const eintraege: string[] = [];
  let aktuell: string[] | null = null;

  const abschluss = () => {
    if (aktuell === null) return;
    const text = aktuell.join('\n').trim();
    if (text) eintraege.push(text);
    aktuell = null;
  };

  for (const zeile of zeilen) {
    if (zeile.startsWith('#')) {
      abschluss();
      continue;
    }
    if (zeile.startsWith('- ')) {
      abschluss();
      aktuell = [zeile.slice(2)];
      continue;
    }
    if (aktuell !== null) aktuell.push(zeile);
  }
  abschluss();

  for (const eintrag of eintraege) {
    for (const treffer of eintrag.matchAll(FETT)) {
      const span = treffer[1];
      if (span === undefined) continue;
      for (const alias of aliaseAus(span)) {
        const schluessel = normalisiereBegriff(alias);
        if (schluessel) map[schluessel] = eintrag;
      }
    }
  }
  return map;
}
