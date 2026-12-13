/*
 * Pure, browser-free derivation: evaluate() turns a raw event log into the
 * learner-facing Summary, buildExport() wraps a filtered slice for download.
 * Neither touches IndexedDB — that split is what makes both trivially
 * testable with hand-written fixture arrays.
 *
 * "Record only what cannot be reconstructed from the sequence" (see
 * types.ts) means the interesting work happens here, not at capture time.
 *
 * One naming convention, not a schema requirement: if a context probe is
 * named "done" (as it is in this app's spur.yaml — the count of completed
 * tasks), evaluate() uses it to compute toFirstDoneMs per section. Call your
 * probe anything else and that one field is simply omitted; everything else
 * here is fully generic.
 */
import type { Catalog, Session, Summary, SpurEvent, SpurExport } from '../types';

const REPEAT_WINDOW_MS = 1500;
const REPEAT_THRESHOLD = 3;
const STALL_MS = 45_000;
/* A question counts as a "retry hurdle" once it has been answered wrong
 * more than once — a single miss is normal, a second one is worth surfacing. */
const RETRY_THRESHOLD = 2;

interface SectionAgg {
  name: string;
  visits: number;
  returns: number;
  dwellMs: number;
  activeMs: number;
  events: number;
  entryMs?: number;
  doneAtEntry?: number;
  toFirstDoneMs?: number;
  doneFound: boolean;
}

/* One row per distinct question (keyed by questionId, falling back to the
 * question text). Only role:'answer' events feed this — a role:'result'
 * event (quiz-done) updates quizResult below instead. Last state wins for
 * everything except firstTryCorrect and the fail bookkeeping, which must
 * see every event to be right. */
interface QuizAgg {
  question: string;
  type?: string;
  quiz?: string;
  correct: boolean;
  attempts: number;
  latencyMs?: number;
  response?: string[];
  answer?: string[];
  firstTryCorrect: boolean;
  failCount: number;
  lastFailMs: number;
  lastFailSection: string;
}

function doneCount(context: Record<string, string>): number | undefined {
  const raw = context.done;
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export function evaluate(events: SpurEvent[], sessions: Session[]): Summary {
  const sorted = [...events].sort((a, b) => a.ms - b.ms || a.n - b.n);

  const sections = new Map<string, SectionAgg>();
  const visited = new Set<string>();
  const eventCounts = new Map<string, { count: number; firstMs: number; lastMs: number }>();
  const hurdles: Summary['hurdles'] = [];

  const sectionOf = (name: string): SectionAgg => {
    let agg = sections.get(name);
    if (!agg) {
      agg = { name, visits: 0, returns: 0, dwellMs: 0, activeMs: 0, events: 0, doneFound: false };
      sections.set(name, agg);
    }
    return agg;
  };

  let currentSection: string | undefined;
  let repeatRun: { event: string; data: string; count: number; startMs: number } | undefined;
  let lastEvent: SpurEvent | undefined;

  const quizAgg = new Map<string, QuizAgg>();
  let quizAnswered = 0;
  let quizLatencyMs = 0;
  let quizResult: { score?: number; passed?: boolean } | undefined;

  for (const e of sorted) {
    /* --- global event tally --- */
    const counter = eventCounts.get(e.event) ?? { count: 0, firstMs: e.ms, lastMs: e.ms };
    counter.count++;
    counter.lastMs = e.ms;
    eventCounts.set(e.event, counter);

    /* --- section bookkeeping: section-kind events are the sole source of
     * truth for "what section is the learner in", regardless of what a
     * given app names its section probe. --- */
    if (e.kind === 'section') {
      const from = e.data.from;
      const to = e.data.to;
      if (currentSection === undefined && from !== undefined) {
        // first change: the "from" value was the implicit starting section,
        // never announced by its own event, so seed it here at session start.
        visited.add(from);
        const seeded = sectionOf(from);
        seeded.visits = 1;
        seeded.entryMs = sorted[0]?.ms ?? e.ms;
      }
      if (from !== undefined) {
        sectionOf(from).dwellMs += e.dwellMs ?? 0;
        sectionOf(from).activeMs += e.dwellMs ?? 0;
      }
      if (to !== undefined) {
        const agg = sectionOf(to);
        agg.visits++;
        if (visited.has(to)) agg.returns++;
        visited.add(to);
        agg.entryMs = e.ms;
        agg.doneAtEntry = doneCount(e.context);
        // toFirstDoneMs stays whatever the FIRST visit produced; a later
        // return visit does not get to overwrite it.
      }
      currentSection = to;
    } else if (currentSection !== undefined) {
      const agg = sectionOf(currentSection);
      agg.events++;
      if (!agg.doneFound && agg.entryMs !== undefined) {
        const done = doneCount(e.context);
        if (done !== undefined && agg.doneAtEntry !== undefined && done > agg.doneAtEntry) {
          agg.toFirstDoneMs = e.ms - agg.entryMs;
          agg.doneFound = true;
        }
      }
    }

    /* --- repeated identical actions: rage clicks --- */
    const dataKey = JSON.stringify(e.data);
    if (repeatRun && repeatRun.event === e.event && repeatRun.data === dataKey && e.ms - repeatRun.startMs <= REPEAT_WINDOW_MS) {
      repeatRun.count++;
    } else {
      if (repeatRun && repeatRun.count >= REPEAT_THRESHOLD) {
        hurdles.push({ section: currentSection ?? '?', kind: 'repeat', count: repeatRun.count, ms: repeatRun.startMs });
      }
      repeatRun = { event: e.event, data: dataKey, count: 1, startMs: e.ms };
    }

    /* --- dead clicks (only meaningful with collect.unknown: yes) --- */
    if (e.event === '?') hurdles.push({ section: currentSection ?? '?', kind: 'dead', count: 1, ms: e.ms });

    /* --- stalls: a large jump in ACTIVE time between consecutive events.
     * activeMs already excludes backgrounded time, so a jump here really is
     * idle-while-visible, not a tab left open over lunch. --- */
    if (lastEvent && e.activeMs - lastEvent.activeMs > STALL_MS) {
      hurdles.push({ section: currentSection ?? '?', kind: 'stall', count: 1, ms: e.activeMs - lastEvent.activeMs });
    }

    /* --- errors --- */
    if (e.kind === 'error' && e.error) {
      hurdles.push({ section: currentSection ?? '?', kind: 'error', count: e.error.count, ms: e.ms });
    }

    /* --- quiz answers: aggregated per question, a 'retry' hurdle only
     * knowable once every attempt at a question has been seen, so the
     * hurdle itself is pushed after the loop (see below), not here. --- */
    if (e.kind === 'quiz' && e.quiz) {
      if (e.quiz.role === 'result') {
        quizResult = { score: e.quiz.score, passed: e.quiz.passed };
      } else if (e.quiz.role === 'answer') {
        quizAnswered++;
        if (e.quiz.latencySource === 'reported' && e.quiz.latencyMs !== undefined) {
          quizLatencyMs += e.quiz.latencyMs;
        }
        const key = e.quiz.questionId ?? e.quiz.question ?? '?';
        const attempts = e.quiz.attempts ?? 1;
        const correct = e.quiz.correct === true;
        const agg = quizAgg.get(key);
        if (!agg) {
          quizAgg.set(key, {
            question: e.quiz.question ?? key,
            type: e.quiz.type,
            quiz: e.quiz.quiz,
            correct,
            attempts,
            latencyMs: e.quiz.latencyMs,
            response: e.quiz.response,
            answer: e.quiz.answer,
            firstTryCorrect: attempts === 1 && correct,
            failCount: correct ? 0 : 1,
            lastFailMs: e.ms,
            lastFailSection: currentSection ?? '?',
          });
        } else {
          agg.question = e.quiz.question ?? agg.question;
          agg.type = e.quiz.type ?? agg.type;
          agg.quiz = e.quiz.quiz ?? agg.quiz;
          agg.correct = correct;
          agg.attempts = attempts;
          agg.latencyMs = e.quiz.latencyMs ?? agg.latencyMs;
          agg.response = e.quiz.response ?? agg.response;
          agg.answer = e.quiz.answer ?? agg.answer;
          if (!correct) {
            agg.failCount++;
            agg.lastFailMs = e.ms;
            agg.lastFailSection = currentSection ?? '?';
          }
        }
      }
    }

    lastEvent = e;
  }
  if (repeatRun && repeatRun.count >= REPEAT_THRESHOLD) {
    hurdles.push({ section: currentSection ?? '?', kind: 'repeat', count: repeatRun.count, ms: repeatRun.startMs });
  }
  for (const agg of quizAgg.values()) {
    if (agg.failCount >= RETRY_THRESHOLD) {
      hurdles.push({ section: agg.lastFailSection, kind: 'retry', count: agg.failCount, ms: agg.lastFailMs });
    }
  }

  const totalMs = sessions.reduce((sum, s) => sum + s.durationMs, 0);
  const activeMs = sessions.reduce((sum, s) => sum + s.activeMs, 0);
  const breakMs = sessions.reduce(
    (sum, s) => sum + (s.breakMs ?? Math.max(0, s.durationMs - s.activeMs)),
    0
  );

  return {
    sessions: sessions.length,
    totalMs,
    activeMs,
    breakMs,
    sections: [...sections.values()].map((s) => ({
      name: s.name,
      visits: s.visits,
      returns: s.returns,
      dwellMs: s.dwellMs,
      activeMs: s.activeMs,
      events: s.events,
      toFirstDoneMs: s.toFirstDoneMs,
    })),
    events: [...eventCounts.entries()].map(([id, c]) => ({ id, ...c })),
    hurdles,
    quiz: quizAnswered > 0 ? buildQuizSummary(quizAgg, quizAnswered, quizLatencyMs, quizResult) : undefined,
  };
}

function buildQuizSummary(
  quizAgg: Map<string, QuizAgg>,
  answered: number,
  latencyMs: number,
  result: { score?: number; passed?: boolean } | undefined
): NonNullable<Summary['quiz']> {
  const items = [...quizAgg.values()];
  const questions = items.length;
  const correct = items.filter((a) => a.correct).length;
  return {
    questions,
    answered,
    correct,
    firstTryCorrect: items.filter((a) => a.firstTryCorrect).length,
    attempts: items.reduce((sum, a) => sum + a.attempts, 0),
    latencyMs,
    score: result?.score,
    passed: result?.passed,
    derivedScore: questions > 0 ? (correct / questions) * 100 : 0,
    items: items.map((a) => ({
      question: a.question,
      type: a.type,
      quiz: a.quiz,
      correct: a.correct,
      attempts: a.attempts,
      latencyMs: a.latencyMs,
      response: a.response,
      answer: a.answer,
    })),
  };
}

export function buildExport(catalog: Catalog, sessions: Session[], events: SpurEvent[], now: number): SpurExport {
  return {
    spur: 1,
    created: new Date(now).toISOString(),
    app: catalog.app,
    build: catalog.build,
    catalog: {
      checksum: catalog.checksum,
      events: catalog.events.map((e) => ({ id: e.id, description: e.description })),
      context: catalog.context.map((p) => ({ name: p.name })),
    },
    sessions,
    events,
    summary: evaluate(events, sessions),
  };
}
