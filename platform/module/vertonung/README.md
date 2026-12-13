# Vertonung — eine Übung präsentieren, erklären und abgeben

Studierende nehmen eine Übung A–F als Folge von **Szenen** auf: Tonspur,
Mauszeigerbahn, Klicks und Reglerwerte, dazu Bilder, die zu bestimmten Zeiten
eingeblendet werden. Abgegeben wird ein Zip. Ein Dozent lädt es auf einer
anderen Maschine, in einer anderen `dist`, und spielt es ab — dabei wird die
Übung **wirklich wieder bedient**: der Reiter wird geklickt, der Regler
geschoben, das Glücksrad dreht auf dasselbe Wort.

Geöffnet wird das Werkzeug über das Mikrofon-Symbol im Kopf, neben dem
Feedback-Symbol; geschlossen über das ✕ in seiner Kopfleiste. Solange es zu
ist — der Auslieferungszustand —, passiert nichts: kein Fenster, kein
IndexedDB, kein Mikrofon.

## Bedienung während der Aufnahme

Zwei Tasten, damit man nicht mitten in der Präsentation ins Werkzeugfenster
greifen muss (jeder Griff dorthin landete sonst als Klick in der Aufnahme):

| Taste | Wirkung |
|---|---|
| Leertaste | hält die Aufnahme an und setzt sie fort — Ton und Ereignisuhr zugleich |
| `B` | blendet die nächste Folie **ohne** Einblendzeit ein; ist gerade eine zu sehen, blendet sie diese aus und schreibt die Ausblendzeit. Wartet keine Folie mehr, passiert nichts. |

Beide greifen nicht, während jemand in ein Feld des Fensters tippt.

Folien beginnen ohne Zeiten und damit ausgeblendet. Der übliche Ablauf ist
also: einmal aufnehmen, die Bilder zur Szene legen, dann mit ⟳ neu aufnehmen
und mit `B` einblenden — beim Neuaufnehmen bleiben die Folien erhalten, ihre
Zeiten fallen weg, weil die alte Zeitachse nicht mehr gilt.

Drei Knöpfe an jedem Folieneintrag: **Ausblenden** löscht nur die Zeiten (der
Eintrag bleibt und wartet wieder auf `B`), **Duplizieren** hängt denselben
Eintrag noch einmal ans Listenende — gleiche Bilddatei, keine Zeiten, damit
sich eine Folie zweimal zeigen lässt —, und **Löschen** entfernt den Eintrag.
Die Bilddaten selbst fallen erst, wenn kein Eintrag mehr auf sie zeigt.

## Wie es sich ins übrige `src/` einklinkt

Lose gekoppelt wie `spur/` und `chat/` (siehe deren READMEs), mit **drei**
Berührungspunkten und keinem vierten:

| Datei | Was dazukommt |
|---|---|
| `src/platform/rahmen/Kopf.tsx` | das Mikrofon-Symbol neben dem Feedback-Symbol |
| `src/App.tsx` | `{vertonungAn && <><VertonungFenster /><Buehne /></>}` |
| `src/styles/platform.css` | die Sektion `/* ==== Vertonung ==== */` |

Dazu die `vertonung-*`-Schlüssel in `content/{de,de-leicht,en}/texte.yaml`.
Wie `chat/` hat dieses Modul **kein eigenes Stylesheet** und **deutsche
Bezeichner** — es liest aus `src/platform/feedback.ts` und ist damit an diese
App gebunden, anders als das portable, englische `spur/`.

Das Fenster hängt in `App.tsx` neben der Route, nicht in `UebungsSeite`: eine
Szene darf über Stationsgrenzen laufen, und `UebungsSeite` remountet bei jedem
Wechsel.

## Die drei Dinge, die eine Wiedergabe tragen

Eine aufgezeichnete Klickfolge blind nachzuspielen genügt nicht. Drei Stellen
mussten dafür gelöst werden — sie sind der eigentliche Inhalt dieses Moduls.

**1. Der Ausgangszustand** (`zustand.ts`). Der gesamte fortbestehende
Übungszustand liegt in zwei `localStorage`-Familien:
`modern-fortschritt-<Übung>` (`src/platform/zustand/fortschritt.ts`) und
`modern-werte-<Übung>-<Station>` (`src/platform/zustand/StationContext.tsx`).
Die Szene merkt sich beide plus die Adresse; die Wiedergabe schreibt sie zurück
und setzt den Hash, der `UebungsSeite` neu aufbaut. Danach steht die Station
exakt wie zu Aufnahmebeginn. Vorlieben des Betrachters (`modern-sprache`,
`modern-feedback-an`, …) sind bewusst **nicht** dabei: eine Wiedergabe darf dem
Dozenten nicht die Sprache umstellen.

**2. Der gesäte Zufall** (`zufall.ts`). Vier Stellen der Serie würfeln — das
Glücksrad (`src/platform/fach/gluecksrad.ts`), das Mischen im Sortierbrett, der
Rechenkern von F und eine Anschauung in E. Ohne Gegenmaßnahme dreht das Rad
beim Abspielen auf ein anderes Wort, und die gesprochene Erklärung passt nicht
mehr zum Bild. Statt vier Komponenten um eine injizierbare Zufallsquelle zu
erweitern (vier Eingriffe in fremden Code, plus jede künftige Stelle, die
jemand vergisst), wird für die Dauer einer Aufnahme oder Wiedergabe
`Math.random` selbst durch einen gesäten Mulberry32 ersetzt und danach
garantiert wieder ausgebaut. Ein Eingriff, an einer Stelle.

**3. Das Wiederfinden der Elemente** (`ziel.ts`). Die Beschreibung kommt
unverändert aus `src/platform/feedback.ts` (`beschreibeZiel`: `data-spur`-Marke,
kompakter CSS-Pfad, Beschriftung) — dort gibt es sie schon für die
Feedback-Pins. Der Rückweg ist aber ein anderer als `findeElementFuerFeedback()`:
das nimmt `querySelector`, also den **ersten** Treffer. Für einen Pin ist ein
Treffer daneben ein Schönheitsfehler; für eine Wiedergabe ist er fatal — der
kompakte Pfad einer Stationslasche passt auf *alle* Laschen, und die Wiedergabe
klickte damit still auf Station 1 statt auf Station 2. Aufgelöst wird deshalb
über alle Treffer, in dieser Reihenfolge:

1. `data-spur`-Marke, wenn eindeutig
2. Pfad, wenn eindeutig
3. Pfad + Beschriftung, wenn die Beschriftung genau einen Treffer trägt
4. Pfad + aufgezeichnete Position in der Trefferliste
5. Beschriftung allein, wenn sie im Dokument eindeutig ist — dieser Anlauf
   rettet die Szene, wenn zwischen Aufnahme und Wiedergabe eine CSS-Klasse
   umbenannt wurde

Die Beschriftung ist dabei nur Unterscheidungsmerkmal, nie Bedingung:
Beschriftungen ändern sich während der Bedienung („aus" → „an"), ein
eindeutiger Pfadtreffer bleibt trotzdem richtig. Was sich nicht auflösen lässt,
wird übersprungen und in der Ereignisliste rot markiert — eine Wiedergabe
bricht nie ab.

## Die Uhr ist der Ton

Die Wiedergabeschleife liest `audio.currentTime`, nicht `performance.now()`.
Nur so kann zwischen gesprochenem Wort und ausgelöstem Klick keine Drift
auflaufen, auch nicht nach einer Pause oder einem Ruckler. Fehlt die Tonspur,
läuft die Szene nach der Uhr weiter, statt gar nicht zu laufen.

Unter der Szenenliste sitzt ein Zeitregler mit Start/Pause und der laufenden
Zeit. Vorwärtsspringen wendet die übersprungenen Ereignisse ohne Animation an,
damit die Station dasteht, als hätte man zugesehen. **Rückwärts** kann die App
nicht — sie macht einen Klick nicht rückgängig; also wird für einen Rücksprung
der Ausgangszustand wiederhergestellt und von vorn bis zur Zielzeit
nachgefahren. Das ist langsamer, aber ehrlich.

## Zip ohne Abhängigkeit (`zip.ts`)

`docs/architecture.md` verspricht eine vollständig selbsttragende `dist` ohne
Runtime-Fetch, und `spur/` hält vor, dass ein abgeschlossenes Teilproblem hier
lieber selbst gelöst wird als mit einer Abhängigkeit. Geschrieben wird
ausschließlich *stored* (Methode 0) — Opus-Ton und PNG/JPG sind bereits
komprimiert, Deflate machte sie nur größer. **Gelesen** wird zusätzlich
*deflate* (Methode 8) über das native `DecompressionStream`, denn
`vertonung.md` sieht externe Nachbearbeitung ausdrücklich vor: wer den Ton in
einem anderen Programm schneidet und das Zip mit einem gewöhnlichen
Packprogramm neu packt, liefert Deflate zurück.

Nicht unterstützt: ZIP64, Verschlüsselung, mehrteilige Archive. Oberhalb von
4 GB bricht das Packen mit einer lesbaren Meldung ab.

## Das Abgabeformat

```
steuerung.json
szene-1/ton.webm
szene-1/bild-1.png
szene-2/ton.webm
```

`steuerung.json` beschreibt jede Szene mit Ausgangszustand, Ereignisliste,
Zeigerbahn und Einblendungen (Typen in `typen.ts`). Ereignisse und Zeigerbahn
sind bewusst getrennt: die Bahn ist Massenware und wird nie von Hand
bearbeitet, die Ereignisliste ist klein und im Fenster editierbar. Die Bahn
läuft im 100-ms-Raster (die Wiedergabe interpoliert dazwischen, der Zeiger
zieht also weich nach), speichert Differenzen statt Absolutwerten und zählt
Stillstand, statt ihn zu wiederholen — wer eine Minute redet, ohne die Maus zu
bewegen, kostet eine Zahl statt sechshundert Nullpaare. Sie beginnt erst beim
ersten Klick *mit echter Mausposition*: wo die Maus vorher zufällig lag,
gehört nicht zur Erzählung, und ein per Tastatur ausgelöster Klick meldet 0/0
— der setzte den Zeiger sonst in die linke obere Ecke.

Der Einzel-Export einer Szene hat dasselbe Format mit genau einer Szene. Beim
Import werden Szenen **angehängt**, nie ersetzt, und bekommen frische
Kennungen und Ordner — sonst überschriebe „szene-1/ton.webm" aus einem fremden
Zip die eigene erste Szene.

## Was hier bewusst fehlt

**PDF-Seiten.** `vertonung.md` nennt sie; umgesetzt sind nur Bilder. `pdfjs-dist`
kostet rund 350 KB Bundle für einen Randfall — Folien lassen sich vorher als
PNG exportieren. Der Chromium-eigene PDF-Betrachter über
`<embed src="blob:…#page=3">` wäre die abhängigkeitsfreie Alternative, falls es
doch gebraucht wird.

**Ein Arbeitsverzeichnis** (`showDirectoryPicker`, ein Unterordner je Szene auf
der Platte). Aufnahmen liegen in IndexedDB, abgegeben wird per Zip. Das
funktioniert in jedem Browser und ohne Berechtigungsdialog; das
Arbeitsverzeichnis ließe sich später ergänzen, ohne das Format zu ändern.

**Videocapture.** Geprüft: ginge plugin-frei über `getDisplayMedia` plus einen
zweiten `MediaRecorder` mit `video/webm;codecs=vp9,opus`. Dagegen sprechen drei
Dinge: jede Aufnahme braucht eine eigene, nicht merkbare Freigabe des Nutzers;
die Dateien sind ein bis zwei Größenordnungen größer als Ton + Steuerdatei und
sprengen eine Zip-Abgabe; und ein Video macht die Steuerdatei überflüssig und
damit die Prüfungsleistung weniger überprüfbar. Das Schema ist offen genug, um
später ein `video:`-Feld je Szene zu ergänzen.

**Aufzeichnen in `spur`.** Aus demselben Grund wie bei `chat/` (siehe dessen
README): die App verspricht im Aufzeichnungs-Abschnitt der Einstellungen, dass
nichts den Browser verlässt; eine Tonspur dort hineinzumischen würde diese
Zusage verwässern. `spur/` zeichnet außerdem ausdrücklich keine Mausbewegung
auf und ist auf 4000 Ereignisse gedeckelt — eine Zeigerbahn hätte den Deckel in
Minuten gesprengt.

## Grenzen, die man kennen sollte

- **Mikrofon braucht einen sicheren Kontext.** Über die LAN-Adresse aus
  `server.host: '0.0.0.0'` (`vite.config.ts`) verweigert Chromium
  `getUserMedia`. Nur `localhost` oder HTTPS. Ohne Mikrofon läuft die Aufnahme
  stumm weiter und das Fenster nennt den Grund.
- **Inhaltsänderungen.** Wird eine Station zwischen Aufnahme und Wiedergabe
  inhaltlich umgebaut, finden einzelne Ereignisse ihr Ziel nicht mehr. Sie
  werden markiert, die Szene läuft weiter. Eine Umbenennung von CSS-Klassen
  fängt Anlauf 5 ab, ein entfernter Knopf nicht.
- **Fenstergröße.** Die Zeigerbahn ist in CSS-Pixeln der Aufnahme
  aufgezeichnet und wird beim Abspielen umgerechnet. Weicht das Fenster um mehr
  als 10 % ab, sagt das Fenster das — die Station bricht dann anders um, und
  der Zeiger kann neben dem gemeinten Knopf landen.
- **Der Ausgangszustand umfasst Reiter und Scrollposition**, nicht aber die
  Mausposition — die entsteht erst mit dem ersten Klick.
- **Ein Zufallsgenerator für alle.** Solange `zufall.ts` eingebaut ist, sind
  *alle* `Math.random`-Aufrufe der Seite gesät. Das ist der Zweck, aber es
  heißt auch: nichts anderes darf sich in dieser Zeit auf echten Zufall
  verlassen.

## Dateien

```
typen.ts                Szene, Ereignis, Zeigerbahn, Medienmarke, Steuerdatei
einstellungen.ts        localStorage 'modern-vertonung-an' + Hörerregister
speicher.ts             IndexedDB 'vertonung-uebung' + Rückfall in den Arbeitsspeicher
ziel.ts                 Element ↔ Zielbeschreibung
zufall.ts               Mulberry32 + Ein-/Ausbau von Math.random
zustand.ts              Schnappschuss/Wiederherstellung der Übungsschlüssel
zeitachse.ts            pur: Fälligkeit, Zeigerbahn, Skalierung, Einblendungen
aufnahme.ts             Mikrofon + Ereignis- und Zeigermitschnitt
wiedergabe.ts           der Abspieler (Ton als Uhr)
zip.ts                  Mini-Zip: schreiben (stored), lesen (stored & deflate)
paket.ts                Szenen ↔ Zip
buehnenbild.ts          Zustand des Wiedergabe-Overlays + Hörerregister
Buehne.tsx              das Overlay: Zeiger, Klickring, Folie
VertonungFenster.tsx    das Werkzeugfenster
```

Tests: `test/vertonung-{zip,speicher,zeitachse,ziel,paket,wiedergabe,fenster,schalter}.test.*`
