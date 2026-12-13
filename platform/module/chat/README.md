# Chat — Rückfragen an ein Sprachmodell, im Kontext der aktuellen Station

Kleiner Chat-Overlay für `uebung/modern`, ähnlich lose gekoppelt wie
`spur/` (siehe `spur/README.md`): eine eigenständige Mappe, die sich mit
genau drei Integrationspunkten ins übrige `src/` einklinkt (`App.tsx`,
`Kopf.tsx`, `EinstellungenDialog.tsx`), statt sich in bestehende Komponenten
zu verweben.

Anders als `spur/` darf `chat/` aus `src/platform/` importieren — der
Breadcrumb-Leser (`leseTabKrume`) und die Ziel-Beschreibung
(`beschreibeZiel`/`sinnvollesZiel`) existieren dort bereits (in
`feedback.ts`) und werden hier wiederverwendet statt dupliziert. Deshalb
sind die Bezeichner hier deutsch, wie im übrigen `src/` — nicht englisch wie
in `spur/`.

## Warum es das erste `fetch` im Projekt ist

`docs/architecture.md` legt fest, dass die gebaute App vollständig
selbsttragend ist — kein Runtime-Netzaufruf, damit `dist` auch offline
läuft. Der Chat bricht diese Regel bewusst, aber streng opt-in: Ohne
`openai_api_key` im `localStorage` wird weder ein Icon gerendert noch
irgendeine Datei aus `chat/` geladen — der Offline-Fall bleibt unverändert.
Erst wer selbst einen Schlüssel in den Einstellungen einträgt, aktiviert
den Netzaufruf.

**Der Schlüssel liegt im Klartext im `localStorage`** — für jedes Skript
derselben Origin lesbar. Das ist für ein Lern-Tool, in das man einen
eigenen, gering limitierten Testschlüssel einträgt, ein akzeptabler
Kompromiss, aber kein Ort für einen produktiven oder teuren Schlüssel. Der
Hinweistext im Einstellungsdialog sagt das.

## Datenfluss

1. `chat/einstellungen.ts` hält Schlüssel, Adresse und den Offen/Zu-Zustand
   der Box im `localStorage` (`openai_api_key`, `openai_api_url`) bzw. in
   einer modulinternen Hörerregistrierung — nicht in React-State, weil der
   auslösende Knopf (`Kopf.tsx`, innerhalb der remountenden
   `UebungsSeite`) und das Fenster (`App.tsx`) in unterschiedlichen
   React-Teilbäumen leben.
2. Beim Absenden liest `ChatFenster.tsx` das zuletzt angeklickte Element
   (eigener capture-phase-Klicklistener, wie in `FeedbackFenster.tsx`) und
   übergibt es an `chat/kontext.ts` → `baueSystemprompt()`, das daraus
   zusammen mit `leseTabKrume()` einen kurzen Systemprompt baut. Der wird
   bei **jedem** Absenden neu gebaut, damit er die aktuelle Stelle im Kurs
   trägt — der Gesprächsverlauf selbst hält nur `user`/`assistant`.
3. `chat/client.ts` → `stromeAntwort()` schickt die Nachrichten an eine
   OpenAI-kompatible `/chat/completions`-API (`stream: true`) und liest die
   SSE-Antwort Stück für Stück.
4. `ChatFenster.tsx` rendert die Antwort als Markdown (Wiederverwendung von
   `src/platform/bloecke/Markdown.tsx`), Nutzertext bleibt reiner Text.
5. Der Verlauf lebt nur im Speicher der Komponente — kein `localStorage`,
   kein IndexedDB. „Verlauf exportieren" (`chat/verlauf.ts` →
   `alsMarkdown()`) baut daraus eine `.md`-Datei zum Herunterladen, „Neuer
   Chat" verwirft ihn.

## Dateien

```
typen.ts               Nachricht ({rolle, inhalt}), ChatFehler
einstellungen.ts        localStorage (Key/URL) + Hörerregister für Icon & Offen-Zustand
client.ts                endpunkt() + stromeAntwort() (fetch, SSE-Parser)
kontext.ts                baueSystemprompt() — nutzt src/platform/feedback.ts
verlauf.ts                alsMarkdown() — reine Formatierung, kein DOM
ChatFenster.tsx            das Overlay
ChatEinstellungen.tsx       die zwei Felder im Einstellungsdialog
```

## Was hier bewusst fehlt

Kein Aufzeichnen in `spur` — die App verspricht an anderer Stelle
(„Aufzeichnung"-Abschnitt der Einstellungen) ausdrücklich, dass nichts den
Browser verlässt; Chat-Inhalte dort mit hineinzumischen würde diese Zusage
verwässern. Kein persistenter Verlauf, keine mehreren Unterhaltungen.
Die Modellwahl kommt aus dem `/models`-Endpunkt der hinterlegten API
(Vorauswahl: Luna — `gpt-5.6-luna-window`, dann `gpt-5.6-luna` oder
jeder Listenname mit „luna“; gespeichertes Modell nur, wenn Luna nicht
vorkommt. Kurskennwort und Test-Knopf erzwingen Luna erneut). Fehlt
ein gespeichertes Modell, geht der Chat-Request mit
`gpt-5.6-luna-window`. Schlägt das gespeicherte Modell bei der Anfrage
fehl (nicht 401/403), wird einmal `gpt-5.6-luna-window` nachgelegt.
