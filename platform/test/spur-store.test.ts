/*
 * One contract, run against both store implementations: whatever holds for
 * the memory ring must hold for IndexedDB too. Plus IndexedDB-only tests for
 * quota handling and trimming, which the memory ring does not need to prove.
 */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memoryStore, openIndexedDbStore, type Store } from '@modul/spur/runtime/store';
import type { Session, SpurEvent } from '@modul/spur/types';

let dbCounter = 0;

function event(overrides: Partial<SpurEvent> = {}): SpurEvent {
  return {
    session: 's1',
    n: 1,
    kind: 'click',
    event: 'next',
    time: 1000,
    ms: 0,
    activeMs: 0,
    context: {},
    data: {},
    ...overrides,
  };
}

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: 's1',
    start: 1000,
    durationMs: 0,
    activeMs: 0,
    build: '0.0.0-test-00000000',
    checksum: '00000000',
    ...overrides,
  };
}

describe.each([
  ['memory', async () => memoryStore(1000)],
  ['indexeddb', async () => openIndexedDbStore(`spur-test-${dbCounter++}`, 1000)],
] as const)('%s store', (_name, make) => {
  let store: Store;

  beforeEach(async () => {
    store = await make();
  });

  afterEach(() => {
    store.close();
  });

  it('round-trips a write', async () => {
    await store.write([event({ event: 'next' })]);
    const all = await store.read();
    expect(all).toHaveLength(1);
    expect(all[0].event).toBe('next');
    expect(all[0].id).toBeDefined();
  });

  it('filters by session', async () => {
    await store.write([event({ session: 'a' }), event({ session: 'b' })]);
    const a = await store.read({ session: 'a' });
    expect(a).toHaveLength(1);
    expect(a[0].session).toBe('a');
  });

  it('filters by time range', async () => {
    await store.write([event({ time: 100 }), event({ time: 200 }), event({ time: 300 })]);
    const middle = await store.read({ since: 150, until: 250 });
    expect(middle).toHaveLength(1);
    expect(middle[0].time).toBe(200);
  });

  it('filters by event id and kind', async () => {
    await store.write([
      event({ event: 'next', kind: 'click' }),
      event({ event: 'tab', kind: 'click' }),
      event({ event: 'next', kind: 'error' }),
    ]);
    const filtered = await store.read({ events: ['next'], kinds: ['click'] });
    expect(filtered).toHaveLength(1);
  });

  it('counts', async () => {
    await store.write([event(), event(), event()]);
    expect(await store.count()).toBe(3);
  });

  it('stores and lists sessions', async () => {
    await store.putSession(session({ id: 's1' }));
    await store.putSession(session({ id: 's2' }));
    const all = await store.sessions();
    expect(all.map((s) => s.id).sort()).toEqual(['s1', 's2']);
  });

  it('clear() empties everything', async () => {
    await store.write([event()]);
    await store.putSession(session());
    await store.clear();
    expect(await store.count()).toBe(0);
    expect(await store.sessions()).toHaveLength(0);
  });

  it('round-trips a nested quiz object via structured clone', async () => {
    await store.write([
      event({
        kind: 'quiz',
        event: 'quiz-answer',
        quiz: {
          source: 'rise-knowledge-check',
          role: 'answer',
          question: 'Vervollständige das Kreislaufdiagramm!',
          questionId: 'cm2goikop05x13b6fre91lbic',
          type: 'MATCHING',
          correct: false,
          attempts: 1,
          options: [{ text: 'Staat', correct: true }],
          response: ['Staat → 2'],
          answer: ['Staat → 1'],
        },
      }),
    ]);
    const [stored] = await store.read();
    expect(stored.quiz).toEqual({
      source: 'rise-knowledge-check',
      role: 'answer',
      question: 'Vervollständige das Kreislaufdiagramm!',
      questionId: 'cm2goikop05x13b6fre91lbic',
      type: 'MATCHING',
      correct: false,
      attempts: 1,
      options: [{ text: 'Staat', correct: true }],
      response: ['Staat → 2'],
      answer: ['Staat → 1'],
    });
  });

  it('preserves chronological order across separate writes', async () => {
    await store.write([event({ event: 'first' })]);
    await store.write([event({ event: 'second' })]);
    const all = await store.read();
    expect(all.map((e) => e.event)).toEqual(['first', 'second']);
  });
});

describe('memory store trimming', () => {
  it('keeps only the newest maxEvents', async () => {
    const store = memoryStore(3);
    await store.write([event({ event: 'a' }), event({ event: 'b' })]);
    await store.write([event({ event: 'c' }), event({ event: 'd' })]);
    const all = await store.read();
    expect(all.map((e) => e.event)).toEqual(['b', 'c', 'd']);
  });
});

describe('indexeddb store trimming and quota', () => {
  it('trims down to the cap once the 10% hysteresis is crossed', async () => {
    const store = await openIndexedDbStore(`spur-test-${dbCounter++}`, 10);
    // 12 events = 120% of the cap of 10 -> trimming fires.
    for (let i = 0; i < 12; i++) await store.write([event({ event: `e${i}` })]);
    const remaining = await store.count();
    expect(remaining).toBeLessThanOrEqual(10);
    const all = await store.read();
    expect(all[all.length - 1].event).toBe('e11'); // newest survives
  });

  it('retries once after a QuotaExceededError, then succeeds', async () => {
    const store = await openIndexedDbStore(`spur-test-${dbCounter++}`, 1000);
    await store.write([event({ event: 'old-1' }), event({ event: 'old-2' })]);

    /* Force exactly one QuotaExceededError on the very next put() — a
     * synchronous throw from put() is spec-legal for quota errors and, for
     * our write() (which awaits the transaction, not the individual put),
     * behaves identically to the async event-based form. */
    const original = IDBObjectStore.prototype.put;
    let thrown = false;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: unknown[]) {
      if (!thrown) {
        thrown = true;
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      }
      return original.apply(this, args as never);
    };
    try {
      await store.write([event({ event: 'new' })]);
    } finally {
      IDBObjectStore.prototype.put = original;
    }

    expect(thrown).toBe(true);
    const all = await store.read();
    expect(all.some((e) => e.event === 'new')).toBe(true);
  });
});
