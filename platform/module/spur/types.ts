/*
 * Spur — types shared by the build step (validate.ts, build/compile.ts) and
 * the browser runtime (runtime/*). No logic here, and nothing browser- or
 * node-specific, so this file is safe to import from either side.
 */

/* ---- spur.yaml, after validation/defaulting ---- */

export interface StorageConfig {
  db: string;
  maxEvents: number;
}

export interface CollectConfig {
  clicks: boolean;
  inputs: boolean;
  errors: boolean;
  unknown: boolean;
  device: boolean;
  /* Record data.label on every click/value event: the hit element's nearest
   * aria-label, else title, else its visible text (see match.ts's walkAncestors). */
  labels: boolean;
}

export interface LimitsConfig {
  depth: number;
  textLength: number;
  batch: number;
  batchMs: number;
  debounceMs: number;
  probeMs: number;
  errorKinds: number;
}

export type ProbeSource = 'attr' | 'text' | 'count';

export interface Probe {
  name: string;
  selector: string;
  source: ProbeSource;
  attr?: string; // present only when source === 'attr'
  section: boolean;
}

export interface EventRule {
  id: string;
  description: string;
  name?: string;
  pattern?: string; // source regex text; compiled at runtime
  selector?: string;
  text: boolean;
  data: Record<string, string>;
  attrs: Record<string, string>; // dataField -> attribute name
}

export interface Catalog {
  spur: 1;
  app: string;
  storage: StorageConfig;
  collect: CollectConfig;
  limits: LimitsConfig;
  context: Probe[];
  events: EventRule[];
  /* Filled in at build time from package.json + SPRACHE + the checksum below;
   * travels with every session and every export. */
  build: string;
  checksum: string;
}

/* ---- recorded data ---- */

export type EventKind = 'click' | 'value' | 'section' | 'error' | 'custom' | 'quiz';

export interface ErrorInfo {
  type: string;
  message: string;
  frames: string[];
  count: number;
}

/* A quiz option as offered to the learner (an answer choice, or one side of
 * a MATCHING pair). Not every field applies to every question type — see
 * QuizInfo.type. */
export interface QuizOption {
  text: string;
  correct?: boolean; // was among the correct answers
  chosen?: boolean; // the learner picked/paired it
  match?: string; // MATCHING: the target text this source was paired with
}

/* Quiz/knowledge-check data, attached to a kind:'quiz' SpurEvent. Filled in
 * by a host bridge (e.g. scormplayer's rise.ts/scorm.ts) — nothing in this
 * module produces it itself.
 *
 * `role` separates two very different shapes that share one type: an
 * 'answer' is a single question the learner attempted (feeds
 * Summary.quiz's per-question stats); a 'result' is a quiz-level outcome
 * (score/passed only, e.g. from Rise's finishQuiz) and must never be
 * counted as a question by report.ts. */
export interface QuizInfo {
  source: 'rise-answer' | 'rise-knowledge-check' | 'scorm';
  role: 'answer' | 'result';
  quiz?: string; // quizTitle / lesson title
  lessonId?: string;
  question?: string; // plain text; absent for role 'result'
  questionId?: string; // itemId / blockId
  type?: string; // MULTIPLE_CHOICE | MATCHING | TRUE_FALSE | FILL_IN_THE_BLANK | …
  correct?: boolean;
  /* 1-based try count — the first submission is attempt 1. Host bridges
   * normalize their own (often 0-based) retry counters to this. */
  attempts?: number;
  latencyMs?: number;
  /* 'reported': a real duration from the source (e.g. Rise's reportAnswer
   * latency). 'observed': a wall-clock approximation a DOM-watching bridge
   * made up (time since the question became visible). report.ts only sums
   * 'reported' latency — mixing the two would make the total meaningless. */
  latencySource?: 'reported' | 'observed';
  options?: QuizOption[];
  response?: string[]; // what the learner answered, e.g. "Staat → 2" for a MATCHING pair
  answer?: string[]; // what would have been correct
  score?: number;
  passed?: boolean;
}

export interface SpurEvent {
  id?: number; // assigned by IndexedDB (autoIncrement); absent before write
  session: string;
  n: number; // running number within the session
  kind: EventKind;
  event: string; // rule id, or '?' when unmatched
  time: number; // Date.now()
  ms: number; // performance.now() since session start
  activeMs: number; // visible time since session start
  context: Record<string, string>;
  data: Record<string, string>;
  dwellMs?: number; // only on kind 'section'
  error?: ErrorInfo; // only on kind 'error'
  quiz?: QuizInfo; // only on kind 'quiz'
}

export interface Session {
  id: string;
  /* Frei gewählter Anhang hinter dem Zeitstempel der id (Datenspende-Fenster,
   * ✎) — die id bleibt unangetastet, weil sie in jedem SpurEvent.session
   * steht. Die Datei heißt "<id>_<anhang>.json", ohne Anhang "<id>.json";
   * die Oberfläche zeigt beides als "<id>_<anhang>" bzw. nur die id. */
  name?: string;
  start: number;
  end?: number;
  durationMs: number;
  activeMs: number;
  breakMs?: number;
  build: string;
  checksum: string;
  device?: { width: number; height: number; language: string };
}

/* ---- reading and exporting ---- */

export interface Filter {
  session?: string;
  since?: number;
  until?: number;
  events?: string[];
  kinds?: EventKind[];
}

export interface Summary {
  sessions: number;
  totalMs: number;
  activeMs: number;
  breakMs?: number;
  sections: {
    name: string;
    visits: number;
    returns: number;
    dwellMs: number;
    activeMs: number;
    events: number;
    toFirstDoneMs?: number;
  }[];
  events: { id: string; count: number; firstMs: number; lastMs: number }[];
  hurdles: {
    section: string;
    kind: 'repeat' | 'dead' | 'stall' | 'error' | 'retry';
    count: number;
    ms: number;
  }[];
  /* Only present when at least one kind:'quiz', role:'answer' event was
   * recorded — a host with no quiz data gets no quiz block, not zeros. */
  quiz?: {
    questions: number;
    answered: number;
    correct: number;
    firstTryCorrect: number; // attempts === 1 && correct
    attempts: number;
    latencyMs: number; // sum over events with latencySource === 'reported' only
    score?: number; // from the last role:'result' event, if any
    passed?: boolean;
    derivedScore: number; // correct / questions * 100 — always computable
    items: {
      question: string;
      type?: string;
      quiz?: string;
      correct: boolean;
      attempts: number;
      latencyMs?: number;
      response?: string[];
      answer?: string[];
    }[];
  };
}

export interface SpurExport {
  spur: 1;
  created: string; // ISO
  app: string;
  build: string;
  catalog: {
    checksum: string;
    events: { id: string; description: string }[];
    context: { name: string }[];
  };
  sessions: Session[];
  events: SpurEvent[];
  summary: Summary;
}

/* ---- errors ---- */

/* Thrown by validate.ts. Mirrors src/inhalt/schema.ts's InhaltsFehler:
 * one German-content sibling speaks German, this one speaks English because
 * spur.yaml's keys and this whole component are English. */
export class SpurError extends Error {
  constructor(path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = 'SpurError';
  }
}
