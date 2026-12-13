# Übungs-Vorlage

Eine minimale, vollständige App auf der Übungsplattform (`../platform`). Sie
zeigt jedes Konzept der Plattform genau einmal: zwei Übungen (A, B) mit je
zwei Stationen, ein Buch, ein Sortierbrett, ein Kapitel, ein Glossar und
einen eigenen Baustein.

**Gedacht zum Forken:** Dozierende ersetzen die Beispieltexte durch ihre
eigenen, meist mithilfe eines KI-Assistenten, und haben dann ihren Kurs.
Diese Datei ist die Arbeitsanleitung dafür, für Menschen und Agenten.

> **Für Agenten:** Lies diese Datei ganz, bevor du Inhalte änderst. Arbeite
> nur in `content/de/` und `public/medien/`, außer der Auftrag verlangt
> ausdrücklich mehr (Farben, Werkzeuge, eigene Bausteine). Prüfe jede
> Änderung mit `npm test` und am Ende mit `npm run build`. Die
> Fehlermeldungen nennen Datei und Grund auf Deutsch.

---

## Schnellstart

```bash
cd uebung
npm install        # einmalig
npm run dev        # Vorschau im Browser, lädt bei jeder Änderung neu
npm test           # prüft alle Inhaltsdateien (Sekunden)
npm run build      # fertiger Kurs in dist/ — eine Sammlung statischer Dateien
```

`dist/` funktioniert ohne Server-Logik und ohne Internet: hochladen auf einen
beliebigen Webspace, ins LMS, oder lokal `index.html` über einen einfachen
Webserver öffnen (`npm run preview`).

## Was du anfasst und was nicht

| Bereich | Wer ändert es? |
|---|---|
| `content/de/**` | **du**: alle Texte, Übungen, Stationen |
| `public/medien/` | **du**: Bilder und Tonaufnahmen |
| `src/styles/leitfarben.css`, `src/styles/fach.css` | du, wenn du Übungen oder Sortierfächer hinzufügst |
| `src/werkzeuge.ts`, `src/konfig.ts` | selten: Werkzeuge an/aus, Speicherpräfix (s. u.) |
| `custom/` | nur für eigene interaktive Bausteine (braucht Programmierkenntnisse) |
| `src/main.tsx`, `src/inhalt.ts`, `src/bloecke.ts`, `src/spur.ts`, `vite.config.ts`, `tsconfig.json` | nicht anfassen |
| `../platform/` | nicht anfassen: gemeinsame Plattform für alle Kurse |

## Verzeichnisbaum

```
uebung/
├── content/de/                       ← alle Inhalte (Deutsch)
│   ├── uebersicht.yaml               Startseite: Kurstitel, Einleitung, Kette der Übungen
│   ├── texte.yaml                    Beschriftungen der Oberfläche (Kurstitel, Merkkasten-Überschriften, Lizenz)
│   ├── glossar.md                    Fachbegriffe mit Erklärung
│   ├── platformhelp.md               Bedienhilfe (Fragezeichen-Symbol); meist unverändert lassen
│   ├── A-grundlagen/                 Übung A
│   │   ├── uebung.yaml               Titel, Farbe, Liste der Stationen, Buch, Sortierbrett
│   │   ├── buch.md                   „Was steckt dahinter?" (Hintergrund-Overlay)
│   │   ├── karten.yaml               Sortierbrett
│   │   ├── chatsystem.md             Kontext für den Chat
│   │   ├── 01-einstieg/              Station 1: tab.yaml + einleitung.md
│   │   └── 02-vertiefung/            Station 2 (optional): tab.yaml + einleitung.md + text.md
│   └── B-anwenden/                   Übung B
│       ├── uebung.yaml               mit Kapitel
│       ├── kapitel-1.md              Text der Kapitelseite
│       ├── chatsystem.md
│       ├── 01-ausprobieren/          zweispaltig, eigener Baustein, Auto-Häkchen; daten.yaml
│       └── 02-abschluss/             ohne Aufträge
├── public/medien/                    Bilder und Ton (beispiel.svg, beispiel.wav)
├── custom/                           eigene Bausteine (Programmcode)
│   ├── B-anwenden/index.ts           welche Bausteine Übung B benutzen darf
│   └── beispiel/Zaehler.tsx          der Beispielbaustein beispiel/zaehler
├── src/                              Verdrahtung der App (konfig, werkzeuge, styles)
├── test/                             automatische Prüfungen der Inhalte
└── spur.yaml / spur.meta.json        was die Datenspende aufzeichnet (meta wird erzeugt)
```

## Wo welches Konzept in der Vorlage steht

| Konzept | Beispiel |
|---|---|
| Startseite, Kette, externer Link, Zurück-Link | `content/de/uebersicht.yaml` |
| Übung mit Buch, Sortierbrett, Fußzeile, Buch-Knopf, geplanter Station | `A-grundlagen/uebung.yaml` |
| Text, Bild, Ton, Umweg (abzweig), Merkkasten, Weiter-Knopf, `wenn: erledigt`, Selbst-Häkchen | `A-grundlagen/01-einstieg/tab.yaml` |
| Optionale Station, Text aus eigener Datei, Merkkasten mit eigenem Titel, Weiter mit Ziel | `A-grundlagen/02-vertiefung/tab.yaml` |
| Sortierbrett mit eigenen Fächern, `runde`, `bsp` | `A-grundlagen/karten.yaml` + `src/styles/fach.css` |
| Kapitel | `B-anwenden/uebung.yaml` + `kapitel-1.md` |
| Zwei Spalten, eigener Baustein, Auto-Häkchen (`signal`), Daten aus Datei | `B-anwenden/01-ausprobieren/` |
| Station ohne Aufträge, Sprung zu Station und Kapitel | `B-anwenden/02-abschluss/tab.yaml` |
| Glossar | `content/de/glossar.md` (wirkt auf **fett**/*kursiv* gesetzte Begriffe) |
| Chat-Kontext | `*/chatsystem.md` |
| Leitfarbe | `src/styles/leitfarben.css` |

Jede dieser Dateien ist ausführlich kommentiert (Zeilen mit `#` in YAML,
`<!-- … -->` in Markdown). Die Kommentare dürfen bleiben oder weg.

---

## Referenz: die Inhaltsdateien

Allgemein:

- YAML: Einrückung mit **Leerzeichen**, nie Tabs.
- Texte mit Doppelpunkt, `#`, Anführungszeichen oder am Anfang mit `-`/`*`
  gehören in `"…"`. Für lange Texte `>-` (Zeilen werden zusammengefügt) oder
  `|` (Zeilenumbrüche bleiben, nötig für Markdown-Listen) verwenden.
- Ja/Nein heißt `ja`/`nein`.
- Dateiverweise sind relativ zum Verzeichnis der Datei, die sie nennt.
- Markdown: `**fett**`, `*kursiv*`, Listen, `[Links](https://…)`, Tabellen;
  HTML ist erlaubt.

### `uebersicht.yaml`: Startseite

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `marke` | ja | kleine Zeile über dem Titel |
| `titel` | ja | Kurstitel |
| `leads` | ja | Liste von Einleitungsabsätzen |
| `zurueck` | nein | `{ text, link }`: Link oben zu einer übergeordneten Seite |
| `kette` | ja | Liste der Übungen in Reihenfolge |
| `kette[].nr`, `.titel`, `.text`, `.teil` | ja | Nummer, Titel, Kurzbeschreibung, „Teil x von y" |
| `kette[].uebung` **oder** `kette[].link` | genau eins | Id einer Übung (`A`) oder externe Adresse |

Jede Übung muss in der Kette stehen (prüft `npm test`).

### `<X>-<slug>/uebung.yaml`: eine Übung

Verzeichnisname: Großbuchstabe + Bindestrich + Kurzname, z. B. `C-statistik`.

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | ja | Kurzname, eindeutig, landet in der Adresse (`#/C/1`); üblich: der Buchstabe |
| `slug` | ja | Kurzname in Kleinbuchstaben |
| `typzeile` | ja | kleine Zeile über dem Titel |
| `titel`, `untertitel` | ja | Kopf der Übung |
| `leitfarbe` | ja | Name einer Farbe aus `src/styles/leitfarben.css` |
| `stationen` | ja | Liste `{ nr, dir }`: Nummer und Stationsverzeichnis |
| `stationen[].geplant` | statt `dir` | nur ein Name: Station erscheint gesperrt als „in Arbeit" |
| `stationen[].kapitel` | nein | Nummer des Kapitels, zu dem die Station gehört |
| `buch` | nein | Markdown-Datei des Buch-Overlays |
| `sortierbrett` | nein | YAML-Datei des Sortierbretts |
| `fusszeile` | nein | Text unter der Übung |
| `direkteinstieg` | nein | `[{ knopf, emoji, ziel: buch }]`: Beschriftung des Buch-Knopfs |
| `kapitel` | nein | `[{ nr, titel, text: datei.md }]`, s. u. |

**Waisenprüfung:** Jedes Stationsverzeichnis mit `tab.yaml` muss in
`stationen:` stehen, und jedes `dir:` dort muss existieren.

**Kapitel:** `nr` nur aus Buchstaben, Ziffern und Bindestrich. Stationen
eines Kapitels stehen zusammen, Stationen ohne Kapitel nur am Ende, und die
Kapitel stehen in derselben Reihenfolge wie ihre Stationen. Jedes Kapitel
braucht mindestens eine Station.

### `<NN>-<name>/tab.yaml`: eine Station

Verzeichnisname: zweistellige Nummer + Bindestrich + Kurzname, z. B.
`03-mittelwert`. Daneben liegt meist `einleitung.md`.

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `name` | ja | Beschriftung des Reiters |
| `opt` | nein | `ja` = optional (im Schnellweg blass); Vorgabe `nein` |
| `band.ueberschrift` | ja | Überschrift der Station |
| `band.einleitung` | nein | Markdown-Datei mit der Einleitung |
| `auftraege` | nein | **höchstens 3** Aufgaben; ohne Aufträge ist die Station sofort erledigt |
| `auftraege[].text` | ja | Text der Aufgabe |
| `auftraege[].selbst: ja` **oder** `auftraege[].signal: <name>` | genau eins | Lernende haken selbst ab, **oder** ein eigener Baustein hakt ab |
| `werk.voll` **oder** `werk.links` + `werk.rechts` | eins davon | Bausteine einspaltig oder zweispaltig |

Eine Station ist **erledigt**, wenn alle Aufträge erfüllt sind. Dann wird die
nächste Station frei („Gründlich"). Im „Schnellweg" sind alle Stationen
sofort offen.

### Die sieben Bausteine (Einträge in `werk`)

Jeder Baustein hat genau einen der folgenden Typen. Jeder darf zusätzlich
`wenn: erledigt` tragen: Dann erscheint er erst, wenn die Station erledigt
ist.

```yaml
- md: "Text in **Markdown**"           # oder ein Dateiname: md: text.md

- bild:
    quelle: medien/foto.jpg            # Pfad unter public/
    alt: "Was auf dem Bild zu sehen ist"   # Pflicht (Barrierefreiheit)
    bu: "Bildunterschrift"             # optional

- ton:
    quelle: medien/aufnahme.mp3        # Pfad unter public/
    titel: "Titel der Aufnahme"        # Pflicht
    dauer: "1:20"                      # optional, Anzeige vor dem Laden

- merk:
    art: kern                          # kern | grund | umgang | besser | gestalt
    text: "Die Merksatz-Aussage."
    titel: "Eigene Überschrift"        # optional; sonst aus texte.yaml (merk-kicker)

- abzweig:                             # Einladung zu einem Umweg
    titel: "Lust auf mehr?"
    text: "Kurze Erklärung."
    knopf: "Beschriftung"
    ziel: buch                         # siehe Sprungziele

- weiter: "Weiter zu …"                # zur nächsten Station (bzw. nächsten Übung)
- weiter: { text: "Zum Sortierbrett", ziel: sortierbrett }

- custom: beispiel/zaehler             # eigener Baustein, siehe unten
  params: { … }
```

**Sprungziele** (`ziel:` bei `abzweig` und `weiter`): `buch`,
`sortierbrett`, `station-<nr>` (z. B. `station-2`), `kapitel-<nr>` (z. B.
`kapitel-I`). Ein Ziel muss in derselben Übung existieren (prüft `npm test`).

**Ton:** Alle `ton:`-Bausteine einer Station teilen sich einen Player oben in
der Station. Im Text steht an ihrer Stelle ein Lautsprecher-Symbol.
Formate: mp3, wav, m4a, ogg.

**Dateien in `params`:** `{ datei: daten.yaml }` setzt den Inhalt einer
`.yaml`-, `.json`- oder `.md`-Datei ein, `{ datei: daten.yaml, wert: schluessel }`
nur einen Schlüssel daraus.

### `karten.yaml`: Sortierbrett

```yaml
runde: 4                    # optional: Karten pro Runde; ohne Angabe alle
intro: "Einleitungssatz"
faecher:
  - { id: rahmen, titel: "Fachname", text: "Was in dieses Fach gehört" }
karten:
  - t: "Die Aussage auf der Karte"
    a: rahmen               # id des richtigen Fachs
    e: "Erklärung nach der Antwort"
    bsp: { vage: "schlechtes Beispiel", genau: "gutes Beispiel" }   # optional
```

Jedes Fach braucht mindestens eine Karte. **Fach-Ids brauchen eine Farbe:**
Die Ids `grund`, `umgang`, `besser`, `gestalt` haben schon eine. Eigene Ids
bekommen drei Zeilen in `src/styles/fach.css` (Anleitung im Kopf der Datei).

### `buch.md`: Buch-Overlay

Markdown mit HTML. Aufbau wie im Beispiel: `## Titel`, eine Zeile
`<p class="lead">…</p>`, dann Abschnitte mit `<h3 data-nr="Abschnitt eins">…</h3>`.

### `glossar.md`

```markdown
- **Begriff**: Erklärung, darf über
  mehrere Zeilen gehen.
```

Ein Begriff wird in Stationstexten markiert (kleines Dreieck mit
Erklärung), wenn er dort **fett** oder *kursiv* steht.

### `chatsystem.md`

Ein paar Sätze, worum es in der Übung geht und wie der Chat antworten soll.
Ist nur wirksam, wenn das Chat-Werkzeug aktiv ist. Die Datei ist optional.

### `texte.yaml`

Alle Beschriftungen der Oberfläche. **Kein Schlüssel darf fehlen.** Werte
dürfen geändert werden. Anpassen sollte man `titel` (Kursname im
Browser-Tab), `merk-kicker` (Überschriften der fünf Merkkasten-Arten),
`lizenz-*` und `copy-*` (Fußzeile). Bei Bedarf auch `index.html`
`<title>`.

---

## Rezepte

**Inhalt einer Station ändern:** `tab.yaml` und `einleitung.md` der Station
bearbeiten. Mehr ist nicht nötig.

**Neue Station:**
1. Verzeichnis anlegen, z. B. `content/de/A-grundlagen/03-neues-thema/`,
   mit `tab.yaml` (eine bestehende als Vorlage kopieren) und `einleitung.md`.
2. In `A-grundlagen/uebung.yaml` unter `stationen:` eintragen:
   `- { nr: 3, dir: 03-neues-thema }` (ggf. den `geplant:`-Eintrag ersetzen).
3. Den Weiter-Knopf der vorherigen Station prüfen (Text „Weiter zu …").

**Station entfernen oder umbenennen:** Verzeichnis löschen bzw. umbenennen
**und** `stationen:` anpassen. Sprungziele `station-<nr>` prüfen.

**Neue Übung:**
1. Ein Verzeichnis kopieren, z. B. `A-grundlagen` → `C-statistik`.
2. In `C-statistik/uebung.yaml`: `id: C`, `slug`, Titel, `leitfarbe`,
   `stationen` anpassen. Nicht benötigte Felder (`buch`, `sortierbrett`,
   `kapitel`) samt Dateien entfernen.
3. Leitfarbe in `src/styles/leitfarben.css` ergänzen (zwei Zeilen).
4. In `uebersicht.yaml` einen Ketten-Eintrag mit `uebung: C` ergänzen und
   die `teil:`- und `typzeile:`-Angaben („Teil x von y") aller Übungen
   nachziehen.

**Übung oder Beispielinhalt entfernen:** Verzeichnis löschen, Ketten-Eintrag
in `uebersicht.yaml` löschen, Leitfarbe darf bleiben. Wird `B-anwenden`
gelöscht, kann `custom/B-anwenden/` mit weg. Übrig gebliebene Bausteine
stören nicht.

**Bild oder Ton:** Datei nach `public/medien/` legen (Dateiname ohne
Leerzeichen und Umlaute) und mit `quelle: medien/<datei>` einbinden.
`npm test` meldet fehlende Dateien.

**Leitfarbe:** In `leitfarben.css` je eine Zeile für dunkel und hell. Kein
Rot, Grün oder Gelb, denn diese Farben stehen für richtig, falsch und die
Bedienung.

**Kurs umbenennen:** `uebersicht.yaml` (`titel`, `marke`), `texte.yaml`
(`titel`), `index.html` (`<title>`).

## Eigener Baustein (nur mit Programmierkenntnissen)

Nur nötig, wenn keiner der sieben Bausteine reicht, z. B. für ein Quiz, einen
Regler oder ein Rechenfeld. Ein Baustein ist eine React-Komponente.
`custom/beispiel/Zaehler.tsx` ist die kommentierte Vorlage.

1. Komponente in `custom/<gruppe>/<Name>.tsx` anlegen. Sie bekommt
   `{ params }` aus der `tab.yaml`.
2. In `custom/<Übungsverzeichnis>/index.ts` unter einem Namen registrieren.
   Der Verzeichnisname muss exakt dem der Übung entsprechen.
3. In `tab.yaml`: `- custom: <name>` mit `params:`.
4. Soll der Baustein einen Auftrag abhaken: In der Komponente
   `nutzeStation().melde('<signal>')` aufrufen, in `tab.yaml`
   `- { text: …, signal: <signal> }`.
5. Zustand, der Neuladen überleben soll: `nutzeTabWert(name, start)` statt
   `useState`.
6. Farben aus den Plattform-Variablen nehmen (`var(--karte)`, `var(--kante)`,
   `var(--gut-text)`, …), dann passt der Baustein in beide Themen.
7. Soll die Datenspende Klicks darauf erkennen, einen Eintrag in `spur.yaml`
   ergänzen (Abschnitt `custom/*`).

## Werkzeuge (Symbole oben rechts)

Alle vier sind in `src/werkzeuge.ts` eingeschaltet. **Abschalten:** den
Import und die `registriereWerkzeug(...)`-Zeile löschen.

| Werkzeug | Was es tut | Beachten |
|---|---|---|
| **Datenspende** (spur) | zeichnet Klicks lokal im Browser auf; Lernende können sie per Knopf hochladen | Der Upload geht in den S3-Bucket `botpilotfiles` (Präfix und Ordner in `src/konfig.ts`, `datenspende`). Ohne Knopfdruck wird nichts gesendet. |
| **Feedback** | Lernende heften Notizen an beliebige Stellen | braucht die Datenspende; die Notizen gehen mit ihr mit |
| **Vertonung** | Lernende nehmen eine Präsentation der Übung auf (Ton, Mauszeiger, Klicks) und geben ein Zip ab, das Dozierende abspielen | Mikrofon nur auf `localhost` oder über HTTPS |
| **Chat** | Rückfragen an ein Sprachmodell zur aktuellen Station | erst aktiv, wenn in den Einstellungen ein Kurskennwort oder ein eigener API-Schlüssel eingetragen ist; Kontext aus `chatsystem.md` |

## Regeln und Stolpersteine

- **Speicherpräfix:** `speicherPraefix` in `src/konfig.ts` (Vorgabe
  `uebung-`) trennt den Fortschritt verschiedener Kurse im selben Browser.
  Vor der ersten Veröffentlichung auf einen eigenen Wert setzen (dazu
  `uebung-thema` in `index.html`). Danach **nie mehr ändern**, sonst ist der
  Fortschritt aller Lernenden weg.
- **Stations-Ids:** Wer Stationsverzeichnisse oder Übungs-Ids nach der
  Veröffentlichung umbenennt, setzt den Fortschritt dieser Station zurück.
- **Fehlermeldungen lesen:** Ein Fehler in den Inhalten bricht `npm test`,
  `npm run dev` und `npm run build` mit Datei und Grund ab, z. B.
  `A-grundlagen/uebung.yaml: Tab-Verzeichnis "03-neu" existiert, steht aber nicht in "stationen:"`.
- **Höchstens drei Aufträge** pro Station.
- **`werk`** ist entweder `voll` oder `links`/`rechts`, nie beides.
- `spur.meta.json` wird bei `dev`/`build` neu erzeugt. Mit einchecken, nicht
  von Hand bearbeiten.

## Vor dem Abschluss prüfen

```bash
npm test          # alle Inhalte gültig, alle Medien vorhanden, alle Sprungziele gültig
npm run build     # Typprüfung + fertiger Kurs in dist/
```

Beide müssen fehlerfrei durchlaufen. Danach in `npm run dev` die geänderten
Stationen einmal durchklicken.
