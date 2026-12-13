/*
 * YAML-Dateien werden zur Buildzeit zu JSON-Modulen.
 * Ein YAML-Syntaxfehler bricht den Build mit Dateiname und Zeile.
 *
 * Stand bis zur Plattform-Extraktion inline in uebung/modern/vite.config.ts.
 * Liegt hier, weil beide Projekte denselben Transform brauchen: die App für
 * ihren Content-Baum, die Plattform für ihren Fixture-Baum in den Tests.
 */
import type { Plugin } from 'vite';
import yaml from 'js-yaml';

export function yamlAlsModul(): Plugin {
  return {
    name: 'yaml-als-modul',
    transform(code, id) {
      const pfad = id.split('?')[0];
      if (!pfad.endsWith('.yaml') && !pfad.endsWith('.yml')) return null;
      const daten = yaml.load(code, { filename: pfad });
      return { code: `export default ${JSON.stringify(daten)};`, map: null };
    },
  };
}
