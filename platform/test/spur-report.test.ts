/* Pure derivation over hand-written fixtures: dwell, revisits, rage clicks, stalls, time-to-first-completion, export shape. */
import { describe, expect, it } from 'vitest';
import { buildExport, evaluate } from '@modul/spur/runtime/report';
import type { Catalog, QuizInfo, Session, SpurEvent } from '@modul/spur/types';

let seq = 0;
function ev(overrides: Partial<SpurEvent>): SpurEvent {
  seq++;
  return {
    session: 's1',
    n: seq,
    kind: 'click',
    event: 'x',
    time: 1_000_000 + (overrides.ms ?? 0),
    ms: 0,
    activeMs: 0,
    context: {},
    data: {},
    ...overrides,
  };
}

/* Real section-kind events (from match.ts) always carry both "from" and
 * "to" — a section event only ever fires on an actual value transition. */
function section(from: string, to: string, ms: number, dwellMs: number, doneCtx: Record<string, string> = {}): SpurEvent {
  return ev({ kind: 'section', event: 'section', data: { from, to }, ms, activeMs: ms, dwellMs, context: { done: '0', ...doneCtx } });
}

describe('evaluate — sections and dwell', () => {
  it('seeds the implicit starting section once, from the first section event\'s "from"', () => {
    const events = [section('A', 'B', 1000, 1000), section('B', 'A', 2000, 500)];
    const summary = evaluate(events, []);
    const a = summary.sections.find((s) => s.name === 'A')!;
    // one seeded visit at session start, one real revisit via the second event
    expect(a.visits).toBe(2);
    expect(a.returns).toBe(1);
  });

  it('attributes dwellMs to the section being left, and counts a revisit as returns', () => {
    const events = [
      section('start', 'A', 1000, 1000),
      section('A', 'B', 2000, 1000),
      section('B', 'A', 3000, 1000), // back to A
    ];
    const summary = evaluate(events, []);
    const start = summary.sections.find((s) => s.name === 'start')!;
    expect(start.visits).toBe(1);
    expect(start.dwellMs).toBe(1000);

    const a = summary.sections.find((s) => s.name === 'A')!;
    expect(a.visits).toBe(2);
    expect(a.returns).toBe(1);
    expect(a.dwellMs).toBe(1000); // only the first A->B leg attributes to A here

    const b = summary.sections.find((s) => s.name === 'B')!;
    expect(b.visits).toBe(1);
    expect(b.returns).toBe(0);
  });

  it('counts non-section events against the currently active section', () => {
    const events = [section('start', 'A', 0, 0), ev({ event: 'next', ms: 100 }), ev({ event: 'tab', ms: 200 })];
    const summary = evaluate(events, []);
    const a = summary.sections.find((s) => s.name === 'A')!;
    expect(a.events).toBe(2);
  });

  it('computes toFirstDoneMs from the "done" context convention, first visit only', () => {
    const events = [
      section('start', 'A', 0, 0, { done: '2' }),
      ev({ event: 'click-1', ms: 500, context: { done: '2' } }), // no progress yet
      ev({ event: 'click-2', ms: 900, context: { done: '3' } }), // done increased
      section('A', 'B', 1000, 100),
      section('B', 'A', 2000, 1000, { done: '3' }), // return visit
      ev({ event: 'click-3', ms: 2100, context: { done: '4' } }), // must not overwrite
    ];
    const summary = evaluate(events, []);
    const a = summary.sections.find((s) => s.name === 'A')!;
    expect(a.toFirstDoneMs).toBe(900);
  });
});

describe('evaluate — hurdles', () => {
  it('flags 3+ identical actions within the repeat window as a repeat hurdle', () => {
    const events = [
      ev({ event: 'wheel-once', ms: 0, data: { x: '1' } }),
      ev({ event: 'wheel-once', ms: 200, data: { x: '1' } }),
      ev({ event: 'wheel-once', ms: 400, data: { x: '1' } }),
    ];
    const summary = evaluate(events, []);
    expect(summary.hurdles).toContainEqual(expect.objectContaining({ kind: 'repeat', count: 3 }));
  });

  it('does not flag two identical actions as a repeat', () => {
    const events = [ev({ event: 'wheel-once', ms: 0 }), ev({ event: 'wheel-once', ms: 200 })];
    const summary = evaluate(events, []);
    expect(summary.hurdles.filter((h) => h.kind === 'repeat')).toHaveLength(0);
  });

  it('flags a large activeMs gap between consecutive events as a stall', () => {
    const events = [ev({ event: 'a', ms: 0, activeMs: 0 }), ev({ event: 'b', ms: 100_000, activeMs: 100_000 })];
    const summary = evaluate(events, []);
    expect(summary.hurdles).toContainEqual(expect.objectContaining({ kind: 'stall' }));
  });

  it('does not flag a large wall-clock gap that was mostly hidden time', () => {
    // 3 real hours pass, but the tab was hidden for almost all of it.
    const events = [ev({ event: 'a', ms: 0, activeMs: 0 }), ev({ event: 'b', ms: 10_800_000, activeMs: 5000 })];
    const summary = evaluate(events, []);
    expect(summary.hurdles.filter((h) => h.kind === 'stall')).toHaveLength(0);
  });

  it('records one hurdle per error event, using its deduped count', () => {
    const events = [ev({ kind: 'error', event: 'error', error: { type: 'TypeError', message: 'x', frames: [], count: 7 } })];
    const summary = evaluate(events, []);
    expect(summary.hurdles).toContainEqual(expect.objectContaining({ kind: 'error', count: 7 }));
  });

  it('records a dead-click hurdle for unmatched clicks', () => {
    const events = [ev({ event: '?', ms: 0 })];
    const summary = evaluate(events, []);
    expect(summary.hurdles).toContainEqual(expect.objectContaining({ kind: 'dead' }));
  });
});

function quizAnswer(overrides: Partial<QuizInfo> & Pick<QuizInfo, 'question'>, ms = 0): SpurEvent {
  return ev({
    kind: 'quiz',
    event: 'quiz-answer',
    ms,
    quiz: { source: 'rise-knowledge-check', role: 'answer', ...overrides },
  });
}

describe('evaluate — quiz', () => {
  it('is undefined when no quiz answer was recorded', () => {
    const summary = evaluate([ev({ event: 'next' })], []);
    expect(summary.quiz).toBeUndefined();
  });

  it('a role:result event alone does not create a phantom question', () => {
    const events = [
      ev({ kind: 'quiz', event: 'quiz-done', quiz: { source: 'rise-answer', role: 'result', score: 80, passed: true } }),
    ];
    const summary = evaluate(events, []);
    expect(summary.quiz).toBeUndefined();
  });

  it('groups answer events by questionId, last state wins, and reports the last result', () => {
    const events = [
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: false, attempts: 1 }, 0),
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: true, attempts: 2 }, 100),
      ev({ kind: 'quiz', event: 'quiz-done', ms: 200, quiz: { source: 'rise-answer', role: 'result', score: 100, passed: true } }),
    ];
    const summary = evaluate(events, []);
    expect(summary.quiz).toBeDefined();
    expect(summary.quiz!.questions).toBe(1);
    expect(summary.quiz!.answered).toBe(2);
    expect(summary.quiz!.correct).toBe(1);
    expect(summary.quiz!.firstTryCorrect).toBe(0); // the first attempt was wrong
    expect(summary.quiz!.score).toBe(100);
    expect(summary.quiz!.passed).toBe(true);
    expect(summary.quiz!.items).toEqual([expect.objectContaining({ question: 'Q1', correct: true, attempts: 2 })]);
  });

  it('counts firstTryCorrect only when attempts === 1 and correct', () => {
    const events = [quizAnswer({ question: 'Q1', questionId: 'q1', correct: true, attempts: 1 })];
    const summary = evaluate(events, []);
    expect(summary.quiz!.firstTryCorrect).toBe(1);
  });

  it('does not count a correct second attempt as firstTryCorrect (off-by-one guard)', () => {
    const events = [
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: false, attempts: 1 }, 0),
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: true, attempts: 2 }, 100),
    ];
    const summary = evaluate(events, []);
    expect(summary.quiz!.firstTryCorrect).toBe(0);
  });

  it('computes derivedScore from correct/questions even when no score was ever reported', () => {
    const events = [
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: true, attempts: 1 }, 0),
      quizAnswer({ question: 'Q2', questionId: 'q2', correct: false, attempts: 1 }, 100),
    ];
    const summary = evaluate(events, []);
    expect(summary.quiz!.derivedScore).toBe(50);
    expect(summary.quiz!.score).toBeUndefined();
  });

  it('flags a question answered wrong twice as a retry hurdle', () => {
    const events = [
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: false, attempts: 1 }, 0),
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: false, attempts: 2 }, 100),
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: true, attempts: 3 }, 200),
    ];
    const summary = evaluate(events, []);
    expect(summary.hurdles).toContainEqual(expect.objectContaining({ kind: 'retry', count: 2 }));
  });

  it('does not flag a single wrong answer as a retry hurdle', () => {
    const events = [
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: false, attempts: 1 }, 0),
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: true, attempts: 2 }, 100),
    ];
    const summary = evaluate(events, []);
    expect(summary.hurdles.filter((h) => h.kind === 'retry')).toHaveLength(0);
  });

  it('sums latencyMs only over reported (not observed) latency', () => {
    const events = [
      quizAnswer({ question: 'Q1', questionId: 'q1', correct: true, latencyMs: 4000, latencySource: 'reported' }, 0),
      quizAnswer({ question: 'Q2', questionId: 'q2', correct: true, latencyMs: 999_000, latencySource: 'observed' }, 100),
    ];
    const summary = evaluate(events, []);
    expect(summary.quiz!.latencyMs).toBe(4000);
  });
});

describe('evaluate — totals and per-event counts', () => {
  it('sums session durations and active time', () => {
    const sessions: Session[] = [
      { id: 's1', start: 0, durationMs: 1000, activeMs: 800, build: 'b', checksum: 'c' },
      { id: 's2', start: 0, durationMs: 2000, activeMs: 1500, build: 'b', checksum: 'c' },
    ];
    const summary = evaluate([], sessions);
    expect(summary.sessions).toBe(2);
    expect(summary.totalMs).toBe(3000);
    expect(summary.activeMs).toBe(2300);
  });

  it('tallies count/firstMs/lastMs per event id', () => {
    const events = [ev({ event: 'next', ms: 0 }), ev({ event: 'next', ms: 500 }), ev({ event: 'tab', ms: 100 })];
    const summary = evaluate(events, []);
    const next = summary.events.find((e) => e.id === 'next')!;
    expect(next).toEqual({ id: 'next', count: 2, firstMs: 0, lastMs: 500 });
  });
});

describe('buildExport', () => {
  const catalog: Catalog = {
    spur: 1,
    app: 'uebung-modern',
    storage: { db: 'spur', maxEvents: 100 },
    collect: { clicks: true, inputs: false, errors: true, unknown: false, device: false, labels: false },
    limits: { depth: 12, textLength: 60, batch: 20, batchMs: 500, debounceMs: 25, probeMs: 2000, errorKinds: 20 },
    context: [{ name: 'station', selector: '.zi', source: 'text', section: false }],
    events: [{ id: 'next', description: 'Continue', text: false, data: {}, attrs: {} }],
    build: '0.1.0-de-abc123',
    checksum: 'abc123',
  };

  it('embeds the catalog, a summary, and the sessions/events given', () => {
    const sessions: Session[] = [{ id: 's1', start: 0, durationMs: 100, activeMs: 100, build: catalog.build, checksum: catalog.checksum }];
    const events = [ev({ event: 'next' })];
    const out = buildExport(catalog, sessions, events, 1_700_000_000_000);

    expect(out.spur).toBe(1);
    expect(out.app).toBe('uebung-modern');
    expect(out.build).toBe(catalog.build);
    expect(out.catalog.checksum).toBe('abc123');
    expect(out.catalog.events).toEqual([{ id: 'next', description: 'Continue' }]);
    expect(out.catalog.context).toEqual([{ name: 'station' }]);
    expect(out.sessions).toEqual(sessions);
    expect(out.events).toEqual(events);
    expect(out.summary.events[0]).toMatchObject({ id: 'next', count: 1 });
    expect(out.created).toBe(new Date(1_700_000_000_000).toISOString());
  });
});
