# Spur — simple interaction tracking for learner support

Spur watches clicks (and, opt-in, slider/select changes) in a browser app and
stores them in IndexedDB, purely on the client — no server, no network call,
nothing leaves the browser unless the host app explicitly exports it. It
exists to answer three questions for `uebung/modern`: **where do learners
struggle, how long do actions take, and can the app show a learner their own
progress later?** Think xAPI/LRS in spirit — an interpretable stream of
learning statements — without a server, an actor model, or a specification.

It is deliberately small (~1100 lines, zero runtime dependencies) and
deliberately **not** wired into application source code: everything happens
through document-level listeners and CSS selectors declared in `spur.yaml`,
never by editing a component. Copy the `spur/` folder into another app,
write that app's own `spur.yaml`, call `startSpur(catalog)` once, and it
works the same way there.

The module also registers itself at the platform (`werkzeug.tsx`, see
`@platform/werkzeuge/registry`) as a visible, opt-out feature called
**Datenspende** ("data donation") in the UI: an icon showing whether
recording is active, a management window (pause/resume, sessions, download,
optional upload, a look at what was recorded), and a one-time invitation
when a learner finishes an exercise. This is presentation on top of the
runtime described below, not a second tracker — `runtime/` never imports
anything from the UI layer.

## How it works, in one paragraph

`spur.yaml` declares **event rules** (name/regex/selector → a rule id) and
**context probes** (small CSS-selector reads evaluated on every recorded
event, e.g. "which station is active"). At build time, `spur/build/plugin.ts`
(a Vite plugin) validates the YAML and turns it into a typed `spur:catalog`
virtual module, plus writes `spur.meta.json` — the metafile, committed to
git, so a PR that changes what's tracked shows up as a reviewable diff of
event ids and descriptions. At runtime, `startSpur(catalog)` attaches one
`click` listener (capture phase) on `document`, matches the clicked element
against the rules, and writes the result to IndexedDB in small batches.
Nothing here inspects, transforms, or wraps your component code.

## Using it in this app

Already wired: `vite.config.ts` includes `spurPlugin()`, `src/spur.ts` calls
`startSpur(catalog)`, and `src/main.tsx` imports it. Edit `spur.yaml`, run
`npm run dev` or `npm run build:de`, and check the console
(`await window.spur.read()` in DEV) or DevTools → Application → IndexedDB →
`spur-uebung`.

## Using it in another app

1. Copy the `spur/` folder (and `spur.d.ts` at its root) into the new
   project.
2. Write a `spur.yaml` — see the worked example in this repo's own
   `spur.yaml` for the full key list; the shortest valid file is:
   ```yaml
   spur: 1
   app: my-app
   events:
     - { id: click, description: Any click, selector: 'button' }
   ```
3. **With Vite**: add `spurPlugin()` from `spur/build/plugin.ts` to your
   plugin list, add `"spur"` to your `tsconfig.json`'s `include`, then
   `import catalog from 'spur:catalog'` and call `startSpur(catalog)` once
   (e.g. in your entry file, not inside a component that tests render
   repeatedly).
4. **Without Vite**: run `node spur/build/cli.mjs` (needs `esbuild` — most
   toolchains already depend on it; `npm i -D esbuild` if not) to produce
   `spur.catalog.json` and `spur.meta.json`. Import the JSON however your
   bundler prefers and pass it to `startSpur()`.
5. Point your selectors at your own app's markup. That's the whole
   integration — no other file in your app needs to change.

## What gets recorded, and what doesn't

- **Clicks only** (automatic capture). No mouse movement, no scroll, no keystrokes.
  Host code can still call `spur.record(id, data)` for custom events (feedback
  notes, error boundaries); that path is **not** muted by `pause()`.
- **DOM state**, read at click time via `context:` probes and `state`-like
  section-change detection — not observed continuously (no
  `MutationObserver`): every state change in a click-driven UI is *caused*
  by a click, so sampling right after one is enough, and it costs nothing
  between clicks.
- **Errors** (`window.onerror` + `unhandledrejection`), deduplicated and
  capped, if `collect.errors: yes`. See the trade-offs below.
- **A label**, if `collect.labels: yes`: every click/value event gets a
  `data.label` — the clicked element's nearest `aria-label`, else `title`,
  else its collapsed visible text (same nearest-ancestor-wins walk as the
  `data-spur-*` cascade, in `runtime/match.ts`'s `walkAncestors`). This is
  what makes the recorded stream readable without cross-referencing
  `spur.yaml` and the component source: `{"event":"choice","data":{"label":
  "Modell A wählen","on":"ja"}}` instead of just `{"on":"ja"}`. Falls back to
  visible text for elements with no `aria-label` (most of `custom/`), so it
  costs nothing to turn on even before every button carries one.
- **Nothing** unless a rule in `spur.yaml` matches. An unmatched click is
  silently ignored by default (`collect.unknown: no`); flip it to `yes`
  temporarily while setting up a new app, to see what you're missing — it
  records a short `tag.class` path for every dead click.
- **Quiz answers**, if a host bridge feeds them in: `kind: 'quiz'` events
  carry a `quiz: QuizInfo` object (question, options, the learner's
  response, whether it was correct, attempts, latency) alongside the usual
  fields. Nothing in this module produces these itself — a host wires up
  its own bridge (e.g. scormplayer's `rise.ts`/`scorm.ts` wrap an
  Articulate Rise or SCORM API) and calls `spur.record(event, data, {
  kind: 'quiz', quiz })`. `role: 'answer'` events feed `spur.summary()`'s
  `quiz` block (per-question stats, a derived score, a "retry" hurdle for
  a question missed more than once); `role: 'result'` events (e.g. a
  quiz's final score) only update `score`/`passed` there.

## The `data-spur-*` convention (optional)

Application authors can opt an element and its metadata into tracking
without any code beyond the markup itself:

```html
<button data-spur="answer" data-spur-question="3">Submit</button>
```

`data-spur="<name>"` gives an element a name a rule can match with `name:`
or `pattern:`. Any `data-spur-*` attribute on that element **or any
ancestor** cascades into the recorded event's `data` (nearest wins) — so a
`<section data-spur-question="3">` labels every event inside it, with zero
per-element wiring.

## Reading data back, and exporting it

```ts
import { spur } from './spur'; // wherever startSpur() was called

const recent = await spur.read({ since: Date.now() - 3600_000 });
const summary = await spur.summary(); // dwell time, revisits, hurdles per section
```

For "give the learner feedback later", read `spur.summary()` — it is
computed by a pure function (`spur/runtime/report.ts`) over the raw event
log, so the host can call it with any filter without touching storage
directly.

For export, `spur.buildExport()` only **builds** the data — turning it into
a download, or a network request, is the caller's job, deliberately, so the
runtime never needs a "give me a click handler and a filename" API of its
own:

```ts
const data = await spur.buildExport();
const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
const url = URL.createObjectURL(blob);
// host app: <a href={url} download="my-progress.json">…</a> or similar
```

`DatenspendeFenster.tsx` is exactly this pattern, twice: a download link built
the way above, and — only if the host app configured a target
(`konfig().datenspende`) — a single `PUT` via `upload.ts`'s `sendeSpur()`.
Both are explicit button presses; neither runs on its own.

The exported catalog travels **inside** the export (ids + descriptions +
context probe names, not selectors), so a file found years later still says
what `book-read` meant, without needing this repo's `spur.yaml` alongside
it.

## A note on the "done" convention

One thing in `spur/runtime/report.ts` is a naming convention rather than a
schema requirement: if a `context:` probe is named `done` (as it is in this
app's `spur.yaml` — a count of finished tasks), the summary computes
"time to first completion" per section for free. Name your probe anything
else and that one field is simply omitted; everything else in the summary
is fully generic and works regardless of what you call your probes.

## Privacy and data lifetime

- Everything lives in the browser's IndexedDB for that origin, until the
  learner explicitly chooses otherwise: the Datenspende window's "Senden"
  button (`upload.ts`) is the one path anything ever leaves the browser by,
  and it only exists at all when the host app configured a target
  (`konfig().datenspende`). Without that config, only download is offered.
  Recording can be paused or turned off entirely from the same window.
- **Shared/classroom machines**: IndexedDB persists across everyone who uses
  that browser profile. A "session" is per page load, not per person — Spur
  has no notion of identity. Give users a visible way to call `spur.clear()`
  if that matters for your deployment.
- Error messages can echo what a learner typed (a thrown error's message may
  quote input). Messages are capped at 200 characters and stack frames at
  160, but this is not redaction — treat exported data accordingly.
- `data.label` (`collect.labels: yes`) is UI copy, not learner input — it
  comes from the clicked element's `aria-label`/`title`/visible text, capped
  at `limits.text_length` like `data.text`. Never a text field's value (that
  stays `data.value`, gated by `collect.inputs`).
- A third place learner input can land: `quiz.response` on a `kind: 'quiz'`
  event, for a free-text question (e.g. a SCORM/Rise "fill in the blank" or
  short-answer field). A host bridge that records this should cap it the
  same way `data.value` is capped, at `limits.text_length` — this module
  doesn't enforce that itself, since it never produces `quiz` events.
- The event log is capped (`storage.max_events`, default 4000) and trimmed
  oldest-first; there is no separate age-based expiry.

## Error tracking trade-offs

`collect.errors: yes` is the default and the recommendation for this app: it
ships as a static `dist` to machines nobody watches, with no other channel
for "the page broke" versus "the learner is stuck". Two things worth
knowing:

- **Minified stacks.** Vite is configured with `build.sourcemap: 'hidden'`:
  source maps are written next to the bundle but never referenced from it
  (no `sourceMappingURL` comment), so browsers never fetch them and the
  shipped bundle is unchanged in size. Archive the `.map` files if you want
  to resolve stacks later; without them, a captured stack only says which
  minified chunk and line.
- **No React error boundary exists in this app**, so React 18 rethrows
  render errors and `window.onerror` sees them. If a boundary is added
  later, it must call `spur.record('error-boundary', …)` itself — a
  boundary swallows the exception before `onerror` would ever see it.

## xAPI mapping, if you need one

Spur is not xAPI-compliant and doesn't try to be — but the shapes line up
closely enough that a converter script is small:

| Spur | xAPI |
|---|---|
| `SpurEvent.event` (rule id) | verb + object (e.g. `"tab"` → `experienced` `station-tab`) |
| `learner`/session identity | actor (Spur has none by default — add one before converting) |
| `SpurEvent.context` | `context.extensions` |
| `SpurEvent.data` | `result.extensions` or `object.definition.extensions` |
| `SpurEvent.time` | `timestamp` |
| `catalog.events[].description` | the human-readable half of an xAPI verb/activity definition |
| `SpurEvent.quiz.response` / `.answer` | `result.response` |
| `SpurEvent.quiz.correct` | `result.success` |
| `SpurEvent.quiz.latencyMs` | `result.duration` |

## Files

```
spur.yaml                  hand-written config (lives at the app root)
spur.meta.json              generated metafile, committed
spur/
  spur.d.ts                 declares the 'spur:catalog' virtual module for tsc
  types.ts                  shared types (config + recorded data)
  validate.ts                config validation, build/test only
  build/
    compile.ts                yaml text -> { catalog, metaText }, pure Node
    plugin.ts                  the Vite integration
    cli.mjs                    for apps without Vite
  runtime/
    spur.ts                    startSpur() — the public API
    match.ts                   click -> event: rules, probes, dedup
    store.ts                   IndexedDB + memory fallback
    errors.ts                  window.onerror / unhandledrejection
    report.ts                  pure: summary + export builder
  instanz.ts                 setzeSpur()/holeSpur() — the one live instance
  slug.ts                    generated username + session/file naming
  verfolgung.ts              on/off preference + listeners
  ereignisse.ts              "session data changed" listener registry
  offen.ts                   Datenspende window state + the end-of-exercise invitation
  upload.ts                  the one PUT to an optionally configured target
  springen.ts                "jump" from a recorded event back to its element
  werkzeug.tsx               registration at the platform (Knopf, Fenster, hilfeAbschnitt, tourSchritte)
  DatenspendeFenster.tsx     the management window (was SpurEinstellungen.tsx, in the settings dialog)
  DatenspendeListe.tsx       "view recorded events", inside the window
  Einladung.tsx              the end-of-exercise invitation banner
  stil.css                   all of the above's styles
```
