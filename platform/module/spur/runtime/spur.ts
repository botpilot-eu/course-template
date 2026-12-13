/*
 * startSpur() — the orchestrator. Owns the session clock, the write queue,
 * and wires match.ts (what happened) to store.ts (where it's kept). Every
 * method is failure-tolerant: the tracker must never be able to break the
 * app it observes, so a store failure degrades to memory rather than
 * throwing at the caller.
 */
import { captureErrors } from './errors';
import { createMatcher, type CandidateKind, type MatchCandidate, type MatchClock } from './match';
import { buildExport, evaluate } from './report';
import { createStore, type Store } from './store';
import type { Catalog, ErrorInfo, Filter, QuizInfo, Session, SpurEvent, SpurExport, Summary } from '../types';
import { generiereSitzungsName } from '../slug';

export interface SpurOptions {
  build?: string; // default from the catalog
  off?: boolean; // start silent (e.g. consent not yet given)
  store?: Store; // inject a store — the test seam
  root?: Document;
  /* Monotonic clock — the test seam for timing. Defaults to performance.now,
   * which vi.useFakeTimers() does not fake, so tests inject their own. */
  now?: () => number;
}

export interface SpurStatus {
  active: boolean;
  session: string;
  buffered: number;
  recorded: number;
  unknown: number;
  lost: number;
  storage: 'indexeddb' | 'memory';
}

export interface Spur {
  /* extra.kind defaults to 'custom' — existing callers (feedback) are
   * unaffected. extra.quiz is only meaningful with kind:'quiz'. 'error' is
   * excluded: that kind is only ever built by captureErrors' own path. */
  record(event: string, data?: Record<string, string>, extra?: { kind?: CandidateKind; quiz?: QuizInfo }): void;
  read(filter?: Filter): Promise<SpurEvent[]>;
  count(filter?: Filter): Promise<number>;
  summary(filter?: Filter): Promise<Summary>;
  buildExport(filter?: Filter): Promise<SpurExport>;
  flush(): Promise<void>;
  clear(): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): void;
  status(): SpurStatus;
  importData(raw: unknown): Promise<void>;
  sessions(): Promise<Session[]>;
  switchSession(sessionId: string): Promise<void>;
  newSession(customId?: string): Promise<string>;
  deleteSession(sessionId: string): Promise<void>;
  /* Setzt Session.name — den Anhang hinter dem Zeitstempel der id —, ohne
   * die id anzufassen; sie steht in jedem SpurEvent.session und darf sich
   * nie ändern. Leere Eingabe nimmt den Anhang zurück (name wird undefined).
   * Wirkt auch auf eine Sitzung, die noch keine eigene Zeile im
   * Sitzungsspeicher hat (vor dem ersten Flush): dann trägt der nächste
   * Flush den Namen nach. */
  renameSession(sessionId: string, name: string): Promise<void>;
}

function randomId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID().slice(0, 8);
  return Math.random().toString(16).slice(2, 10);
}

export function startSpur(catalog: Catalog, options: SpurOptions = {}): Spur {
  const root = options.root ?? document;
  let sessionId = generiereSitzungsName();
  let sessionName: string | undefined;
  const sessionStart = Date.now();
  const build = options.build ?? catalog.build;

  /* --- clock: activeMs excludes time the tab was hidden --- */
  const now = options.now ?? (() => performance.now());
  const startPerf = now();
  let visibleSince = startPerf;
  let activeAccum = 0;
  let hiddenSince: number | undefined;
  let breakAccumMs = 0;
  const nowActiveMs = () => activeAccum + (root.visibilityState === 'visible' ? now() - visibleSince : 0);
  const nowBreakMs = () => breakAccumMs + (root.visibilityState === 'hidden' && hiddenSince !== undefined ? now() - hiddenSince : 0);

  const clock: MatchClock = {
    ms: () => now() - startPerf,
    activeMs: nowActiveMs,
  };

  const matcher = createMatcher(catalog, root, clock);

  /* --- store: real IndexedDB, or the memory ring if that is unavailable --- */
  let store: Store | undefined = options.store;
  let storageKind: 'indexeddb' | 'memory' = 'memory';
  const ready: Promise<void> = (async () => {
    if (!store) {
      const opened = await createStore(catalog.storage.db, catalog.storage.maxEvents);
      store = opened.store;
      storageKind = opened.kind;
    }
  })();

  let active = !options.off;
  let seq = 0;
  let recorded = 0;
  let unknown = 0;
  let lost = 0;
  let queue: SpurEvent[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | undefined;

  function currentSession(): Session {
    const durationMs = Math.round(now() - startPerf);
    const activeMs = Math.round(nowActiveMs());
    const breakMs = Math.round(nowBreakMs());
    return {
      id: sessionId,
      name: sessionName,
      start: sessionStart,
      durationMs,
      activeMs,
      breakMs,
      build,
      checksum: catalog.checksum,
      device: catalog.collect.device
        ? { width: window.innerWidth, height: window.innerHeight, language: navigator.language }
        : undefined,
    };
  }

  function stamp(candidate: MatchCandidate): SpurEvent {
    seq++;
    return {
      session: sessionId,
      n: seq,
      kind: candidate.kind,
      event: candidate.event,
      time: Date.now(),
      ms: Math.round(clock.ms()),
      activeMs: Math.round(nowActiveMs()),
      context: candidate.context,
      data: candidate.data,
      dwellMs: candidate.dwellMs,
      quiz: candidate.quiz,
    };
  }

  function enqueue(event: SpurEvent) {
    recorded++;
    queue.push(event);
    if (queue.length >= catalog.limits.batch) {
      void flush();
      return;
    }
    if (flushTimer === undefined) flushTimer = setTimeout(() => void flush(), catalog.limits.batchMs);
  }

  async function flush(): Promise<void> {
    if (flushTimer !== undefined) {
      clearTimeout(flushTimer);
      flushTimer = undefined;
    }
    if (queue.length === 0) return;
    const batch = queue;
    queue = [];
    await ready;
    try {
      await store!.write(batch);
      await store!.putSession(currentSession());
    } catch {
      lost += batch.length;
    }
  }

  function onClick(e: MouseEvent) {
    if (!active || !(e.target instanceof Element)) return;
    const outcome = matcher.click(e.target);
    if (!outcome.recognized) unknown++;
    for (const c of outcome.candidates) enqueue(stamp(c));
  }

  function onChange(e: Event) {
    if (!active || !(e.target instanceof Element)) return;
    const outcome = matcher.change(e.target);
    if (!outcome.recognized) unknown++;
    for (const c of outcome.candidates) enqueue(stamp(c));
  }

  function onVisibilityChange() {
    if (root.visibilityState === 'hidden') {
      const currentNow = now();
      activeAccum += currentNow - visibleSince;
      hiddenSince = currentNow;
      void flush();
    } else {
      const currentNow = now();
      if (hiddenSince !== undefined) {
        const breakDuration = Math.round(currentNow - hiddenSince);
        breakAccumMs += breakDuration;
        hiddenSince = undefined;
        enqueue(
          stamp({
            kind: 'custom',
            event: 'break',
            data: {
              breakMs: String(breakDuration),
              reason: 'tab_hidden',
            },
            context: matcher.context(),
          })
        );
      }
      visibleSince = currentNow;
    }
  }

  function onPageHide() {
    void flush();
  }

  root.addEventListener('click', onClick, { capture: true, passive: true });
  if (catalog.collect.inputs) root.addEventListener('change', onChange, { capture: true, passive: true });
  root.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);

  let probeTimer: ReturnType<typeof setInterval> | undefined;
  if (catalog.context.some((p) => p.section)) {
    probeTimer = setInterval(() => {
      if (!active || root.visibilityState !== 'visible') return;
      for (const c of matcher.tick()) enqueue(stamp(c));
    }, catalog.limits.probeMs);
  }

  let errorCapture: { stop(): void } | undefined;
  if (catalog.collect.errors) {
    errorCapture = captureErrors(window, catalog.limits.errorKinds, (info: ErrorInfo) => {
      if (!active) return;
      seq++;
      enqueue({
        session: sessionId,
        n: seq,
        kind: 'error',
        event: 'error',
        time: Date.now(),
        ms: Math.round(clock.ms()),
        activeMs: Math.round(nowActiveMs()),
        context: matcher.context(),
        data: {},
        error: info,
      });
    });
  }

  async function filteredRead(filter?: Filter): Promise<SpurEvent[]> {
    await ready;
    const stored = await store!.read(filter);
    const pending = queue.filter((e) => matchesLocal(e, filter));
    return [...stored, ...pending];
  }

  function matchesLocal(e: SpurEvent, filter?: Filter): boolean {
    if (!filter) return true;
    if (filter.session !== undefined && e.session !== filter.session) return false;
    if (filter.since !== undefined && e.time < filter.since) return false;
    if (filter.until !== undefined && e.time > filter.until) return false;
    if (filter.events !== undefined && !filter.events.includes(e.event)) return false;
    if (filter.kinds !== undefined && !filter.kinds.includes(e.kind)) return false;
    return true;
  }

  return {
    record(event, data = {}, extra) {
      /* Host-emitted (feedback mode, error boundaries, quiz bridges). Pause
       * only mutes automatic click/change/error capture, not an explicit
       * record() — callers that must respect pause (e.g. a quiz bridge)
       * check status().active themselves before calling this. */
      enqueue(stamp({ kind: extra?.kind ?? 'custom', event, data, context: matcher.context(), quiz: extra?.quiz }));
    },

    async read(filter) {
      return filteredRead(filter);
    },

    async count(filter) {
      return (await filteredRead(filter)).length;
    },

    async summary(filter) {
      await ready;
      const events = await filteredRead(filter);
      const sessions = await store!.sessions();
      return evaluate(events, sessions);
    },

    async buildExport(filter) {
      await flush();
      await ready;
      const events = await filteredRead(filter);
      let sessions = store ? await store.sessions() : [];
      if (filter?.session !== undefined) {
        sessions = sessions.filter((s) => s.id === filter.session);
        if (sessions.length === 0) {
          sessions = [currentSession()];
        }
      }
      return buildExport(catalog, sessions, events, Date.now());
    },

    async flush() {
      await flush();
    },

    async clear() {
      if (flushTimer !== undefined) {
        clearTimeout(flushTimer);
        flushTimer = undefined;
      }
      queue = [];
      await ready;
      await store!.clear();
      recorded = 0;
      unknown = 0;
      lost = 0;
    },

    pause() {
      active = false;
    },

    resume() {
      active = true;
    },

    stop() {
      active = false;
      root.removeEventListener('click', onClick, { capture: true });
      root.removeEventListener('change', onChange, { capture: true });
      root.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      if (probeTimer !== undefined) clearInterval(probeTimer);
      errorCapture?.stop();
      void flush().then(() => store?.close());
    },

    status() {
      return {
        active,
        session: sessionId,
        buffered: queue.length,
        recorded,
        unknown,
        lost,
        storage: storageKind,
      };
    },

    async importData(raw: unknown) {
      await flush();
      await ready;
      if (!store) return;
      const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<SpurExport> & { sessions?: Session[]; events?: SpurEvent[] };
      const sessionsList = Array.isArray(obj.sessions) ? obj.sessions : [];
      let eventsList: SpurEvent[] = [];

      const isFeedbackList = Array.isArray(raw) && raw.length > 0 && (raw[0].text !== undefined || raw[0].event === undefined);

      let importedSessionId = '';
      if (sessionsList.length > 0 && sessionsList[0].id) {
        importedSessionId = sessionsList[0].id;
        for (const s of sessionsList) {
          if (s && s.id) await store.putSession(s);
        }
      } else {
        importedSessionId = generiereSitzungsName();
        await store.putSession({
          id: importedSessionId,
          start: Date.now(),
          durationMs: 0,
          activeMs: 0,
          build,
          checksum: catalog.checksum,
        });
      }

      if (isFeedbackList) {
        eventsList = (raw as any[]).map((item, idx) => ({
          session: importedSessionId,
          n: idx + 1,
          kind: 'custom',
          event: 'feedback',
          time: item.timestamp || item.time || Date.now(),
          ms: 0,
          activeMs: 0,
          context: {},
          data: {
            text: item.text ?? '',
            label: item.label ?? '',
            target: item.target ?? '',
            ...(item.mark ? { mark: item.mark } : {}),
            crumb: item.crumb ?? '',
            hash: item.hash ?? '',
            akzeptiert: item.akzeptiert ? 'ja' : 'nein',
          },
        }));
      } else if (Array.isArray(obj.events)) {
        eventsList = obj.events;
      } else if (Array.isArray(raw)) {
        eventsList = raw as SpurEvent[];
      }

      if (eventsList.length > 0) {
        const mappedEvents = eventsList.map((e) => ({
          ...e,
          session: e.session || importedSessionId,
        }));
        await store.write(mappedEvents);
      }

      sessionId = importedSessionId;
    },

    async sessions() {
      await ready;
      return store ? store.sessions() : [];
    },

    async switchSession(id: string) {
      await flush();
      sessionId = id;
      sessionName = undefined;
    },

    async newSession(customId?: string) {
      await flush();
      sessionId = customId || generiereSitzungsName();
      sessionName = undefined;
      seq = 0;
      /* Die neue Sitzung wird sofort aktiv — sie muss deshalb sofort auch
       * als Zeile im Store stehen, nicht erst mit dem nächsten Flush; sonst
       * listet das Fenster nur die alten Sitzungen und die neue ist unsichtbar
       * (flush() legt eine Zeile nur zusammen mit Ereignissen an). */
      await ready;
      if (store) await store.putSession(currentSession());
      return sessionId;
    },

    async deleteSession(id: string) {
      await flush();
      await ready;
      if (store) {
        await store.deleteSession(id);
      }
      if (sessionId === id) {
        const remaining = await store!.sessions();
        if (remaining.length > 0) {
          sessionId = remaining[remaining.length - 1].id;
          sessionName = undefined;
        } else {
          await this.newSession();
        }
      }
    },

    async renameSession(id: string, name: string) {
      await flush();
      await ready;
      /* Der Name ist der Anhang hinter dem Zeitstempel; leer (nach Trim)
       * nimmt ihn zurück, statt einen leeren Namen zu speichern. */
      const anhang = name.trim() || undefined;
      if (id === sessionId) sessionName = anhang;
      if (!store) return;
      const rows = await store.sessions();
      const row = rows.find((s) => s.id === id);
      if (row) {
        await store.putSession({ ...row, name: anhang });
      } else if (id === sessionId) {
        /* Noch keine eigene Zeile (vor dem ersten Flush) — currentSession()
         * trägt sessionName schon, eine Zeile anzulegen macht sie sichtbar. */
        await store.putSession(currentSession());
      }
    },
  };
}
