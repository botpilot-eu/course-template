# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Layout

- `platform/` is the actual repo content: a generic German e-learning platform (React 18, TS, Vite 5, Vitest). **It has no build step.** Apps consume it as source via aliases `@platform` → `platform/src`, `@modul` → `platform/module`, `@inhalt` → the app's `content/de`. Public API: `platform/src/index.ts`. Its `package.json` exists only for tests/typecheck.
- `uebung/` is the template app on the platform, meant to be forked so non-technical lecturers fill in their own content (often via Claude Cowork). **For any content work, follow `uebung/README.md`**: edit only `uebung/content/de/` and `uebung/public/medien/` unless asked otherwise. `makro/` is a deprecated proof of concept; don't use it as a reference or commit it.
- `platform/build/yaml.ts` (Vite YAML plugin) belongs to the platform; apps import it from their `vite.config.ts`.
- Root `pyproject.toml`/`.venv` are vestigial — there is no Python code.
- Docs reference `uebung/modern`, `uebung/flow`, `docs/architecture.md`, `authoring.md` — these live outside this repo.

## Commands (npm; `platform/` and `uebung/` are separate npm projects)

- `platform/`: `npm test` (Vitest/jsdom against `platform/fixture/content`), `npm run typecheck` — `tsc --noEmit` (strict); the only static check, no linter/formatter configured
- `uebung/`: `npm run dev`, `npm test` (content tree, custom refs, media files, jump targets), `npm run build` (`tsc --noEmit && vite build` → `dist/`)
- Single test: `npx vitest run test/<file>.test.ts` or `npx vitest run -t "<name>"`

## Conventions

- Identifiers, file names, comments and docs are German, umlauts transliterated (`pruefeTab`, `bloecke/`). Exception: `platform/module/spur/` runtime uses English and must stay dependency-free — never import UI/platform internals there.
- Files open with a German block comment explaining *why*; keep that style.
- YAML booleans are `ja`/`nein` (also in DOM attrs like `data-ok="ja"`).
- Tool modules register themselves via `platform/src/werkzeuge/registry.ts`; the platform never names a module directly. `rang` orders header icons/settings/tour.

## Content DSL

- Content is validated at import time against `platform/src/inhalt/schema.ts` (`baueInhalt` in `platform/src/inhalt/lade.ts`, throws `InhaltsFehler`). When adding a content field, update the schema and the fixture.
- Every station dir with a `tab.yaml` must be listed in its `uebung.yaml` `stationen:` and vice versa (orphan check).
- `platform/fixture/content/de/texte.yaml` is the contract for UI strings; a missing key throws. A failing `test/fixture.test.tsx` usually means a missing text key.

## Gotchas

- Apps' vite config must keep `resolve.dedupe` for `react`, `react-dom`, `react-markdown`, `remark-gfm`, `rehype-raw`, `js-yaml`, or duplicate copies get bundled.
- spur tracking selectors (in apps' `spur.yaml` → generated, committed `spur.meta.json`) target CSS classes in `platform/src/rahmen/`. Renaming those classes silently breaks tracking.
- An app's `speicherPraefix` keys learners' localStorage progress; changing it wipes their progress.
- Datenspende upload (`platform/module/spur/upload.ts`) PUTs to the real S3 bucket `botpilotfiles`. The chat module calls an external OpenAI-compatible API if a key is in localStorage. Everything else must work offline (no runtime fetch).
- vertonung (mic recording) only works on localhost/HTTPS, and it replaces `Math.random` with a seeded generator while active.
