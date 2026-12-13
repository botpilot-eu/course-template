# Übungsplattform

Der generische Teil der Übungen unter `uebung/`: die Content-DSL samt
Validierung, der pädagogische Rahmen (Kopf, Reiterleiste, Auftragsband,
Arbeitsbereich, Buch, Sortierbrett, Hilfe, Tour), Fortschritt und Gating,
Sprachumschaltung, Hell/Dunkel-Umschaltung (`thema.ts` — opt-in über
`konfig().themen`, Vorgabe ist ein einzelnes dunkles Thema ohne Umschalter)
— und vier eigenständige Werkzeuge, die eine App einzeln dazunehmen oder
weglassen kann.

Herausgelöst aus `uebung/modern` (der Serie A–F), damit eine zweite Übung
dieselbe Mechanik bekommt, ohne sie zu kopieren. `uebung/makro` ist die
dritte App darauf und die erste mit hellem Standardthema sowie den beiden
reinen Darstellungs-Bausteinen `bild:`/`ton:` (siehe
`modern/docs/authoring.md`, „Die sieben Bausteine").

## Kein Build

Die Plattform wird als **Quellcode** eingebunden, nicht als Paket: die App
setzt einen Vite- und einen TypeScript-Alias auf dieses Verzeichnis und
bündelt die Dateien mit ihren eigenen. Kein `dist`, kein `npm install` der
Plattform in der App, keine doppelte React-Fassung.

```ts
// vite.config.ts der App
resolve: {
  dedupe: ['react', 'react-dom', 'react-markdown', 'remark-gfm', 'rehype-raw', 'js-yaml'],
  alias: {
    '@platform': resolve(__dirname, '../platform/src'),
    '@modul':    resolve(__dirname, '../platform/module'),
  },
}
```

`dedupe` ist Pflicht, nicht Kosmetik: dieses Projekt hat eigene
`node_modules` für seine eigenen Tests, und ohne die Regel landet jede
gemeinsame Bibliothek zweimal im Bundle (aufgefallen an zwei js-yaml-Fassungen).

Die eigene `package.json` gibt es für `npm test` und `npm run typecheck` —
die Plattform lässt sich damit prüfen, ohne eine App zu bauen.

## Was eine App mitbringt

Die Plattform greift **nirgends** in die Verzeichnisse der App. Vier Dinge
reicht die App herein, in dieser Reihenfolge:

```ts
import { konfiguriere, setzeInhalt, setzeBloecke, registriereWerkzeug, startPlattform } from '@platform';

konfiguriere({ sprachen: ['de'], namen: { de: 'Deutsch' }, /* … */ speicherPraefix: 'meineapp-' });
setzeInhalt(yamlDateien, mdDateien);   // import.meta.glob über den eigenen content-Baum
setzeBloecke({ 'meine-uebung': bloecke });
registriereWerkzeug(feedbackWerkzeug);
startPlattform();
```

Ein gearbeitetes Beispiel steht in `uebung/modern/src/`: `konfig.ts`,
`inhalt.ts`, `bloecke.ts`, `werkzeuge.ts`, `main.tsx` — fünf kurze Dateien.

**Der Speicherpräfix ist eine Einbahnstraße.** Unter
`<praefix>fortschritt-<Übung>` und `<praefix>werte-<Übung>-<Station>` liegt
der Lernfortschritt in den Browsern der Lernenden. Wer ihn nachträglich
ändert, wirft ihn weg. Die Vorgabe der Plattform ist `uebung-`; `modern`
setzt `modern-`, weil das der historische Wert ist.

Dazu braucht die App ein `content/<sprache>/texte.yaml` mit den
UI-Schlüsseln der Plattform. Welche das sind, steht in
`fixture/content/de/texte.yaml` — das ist zugleich der Vertrag und der
Content-Baum, gegen den die Tests hier laufen.

## Aufbau

```
src/
  index.ts        die dokumentierte öffentliche Fläche
  konfig.ts       was eine App über sich sagt
  start.tsx       startPlattform()
  App.tsx         Routing + die Fenster der Werkzeuge
  inhalt/         DSL: schema.ts (Typen + Validierung), lade.ts, glossar.ts
  seiten/         Übersicht, Übungsseite
  rahmen/         Kopf, Reiter, Auftragsband, Werk, Buch, Merk, Hilfe, Tour …
  bloecke/        BlockRenderer, Markdown, Glossar-Marke, Baustein-Registry
  zustand/        Fortschritt/Gating, StationContext
  kern/           ziel.ts, krume.ts, useHinweis.ts, useZiehFenster.ts
  werkzeuge/      die Registry
  styles/         tokens.css, platform.css, fonts.css
module/
  spur/           Interaktionsaufzeichnung (englisch, auch außerhalb dieses
                  Repos verwendbar — siehe eigenes README)
  feedback/       Rückmeldungen an Elementen, als spur-Ereignisse gespeichert
  vertonung/      Szenen mit Ton und Zeiger aufnehmen und abspielen
  chat/           Rückfragen an ein Sprachmodell (opt-in)
fixture/          minimaler Content-Baum + Aufbau für die eigenen Tests
```

## Werkzeuge

Ein Werkzeug meldet sich selbst an und trägt bei, was es beitragen will:
ein Symbol in der Kopfleiste, ein Fenster neben der Route, einen Abschnitt
im Einstellungsdialog, Schritte in der Tour. Die Plattform kennt kein Modul
namentlich — `werkzeuge/registry.ts` ist die ganze Schnittstelle.

`rang` ordnet Kopfleiste, Dialog und Tour zugleich.

Abhängigkeiten zwischen den Modulen gibt es genau eine: **feedback braucht
spur**, weil die Einträge als spur-Ereignisse in dessen IndexedDB liegen.
`vertonung` und `chat` hängen nur am Plattformkern.

## Tests

`npm test` läuft gegen `fixture/` — einen Kurs mit einer Übung, zwei
Stationen, einem Custom-Baustein und einem Sortierbrett. Fällt
`test/fixture.test.tsx`, stimmt der Vertrag zwischen Plattform und App
nicht mehr (meist ein fehlender Textschlüssel).

Was gegen den echten Inhalt der Serie A–F prüft, liegt in
`uebung/modern/test/` — dort auch alles, was die Fachkomponenten der Serie
betrifft.
