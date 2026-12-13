/*
 * Timing behaviour under fake timers: activeMs excludes hidden time, the
 * section-probe interval only runs while visible, and flush() fires on
 * pagehide. The store is injected (memoryStore) so these tests exercise
 * spur.ts's clock/queue logic, not storage.
 *
 * vi.useFakeTimers() does not fake performance.now() (Vitest 2's toFake
 * list has no "performance" entry), so spur.ts accepts an injectable `now`
 * — the test seam that exists for exactly this reason.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startSpur, type Spur } from '@modul/spur/runtime/spur';
import { memoryStore } from '@modul/spur/runtime/store';
import type { Catalog } from '@modul/spur/types';

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

/* A fake monotonic clock whose advance() moves both itself and vi's fake
 * timers together, so setTimeout/setInterval firing stays in lockstep with
 * what spur.ts reads from `now()`. */
function fakeClock() {
  let value = 0;
  return {
    now: () => value,
    async advance(ms: number) {
      value += ms;
      await vi.advanceTimersByTimeAsync(ms);
    },
  };
}

function catalog(overrides: Partial<Catalog> = {}): Catalog {
  return {
    spur: 1,
    app: 'test',
    storage: { db: 'test', maxEvents: 1000 },
    collect: { clicks: true, inputs: false, errors: false, unknown: false, device: false, labels: false },
    limits: { depth: 12, textLength: 60, batch: 100, batchMs: 5000, debounceMs: 25, probeMs: 1000, errorKinds: 20 },
    context: [{ name: 'section', selector: '#h', source: 'text', section: true }],
    events: [{ id: 'btn', description: 'x', selector: '#btn', text: false, data: {}, attrs: {} }],
    build: 'test',
    checksum: 'test',
    ...overrides,
  };
}

let spur: Spur | undefined;

describe('spur runtime clock', () => {
  beforeEach(() => {
    document.body.innerHTML = '<h2 id="h">Erste Station</h2><button id="btn">go</button>';
    setVisibility('visible');
    vi.useFakeTimers();
  });

  afterEach(() => {
    spur?.stop();
    spur = undefined;
    vi.useRealTimers();
  });

  function click() {
    document.getElementById('btn')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }

  it('activeMs stops advancing while hidden and resumes when visible again', async () => {
    const store = memoryStore(1000);
    const clock = fakeClock();
    spur = startSpur(catalog(), { store, now: clock.now });

    click();
    await clock.advance(1000); // 1s visible
    setVisibility('hidden');
    await clock.advance(5000); // 5s hidden — must not count
    setVisibility('visible');
    await clock.advance(200); // a bit more visible
    click();

    await spur.flush();
    const events = await spur.read({ kinds: ['click'] });
    expect(events).toHaveLength(2);
    // ~1200ms active, definitely not ~6200ms
    expect(events[1].activeMs).toBeGreaterThanOrEqual(1150);
    expect(events[1].activeMs).toBeLessThan(2000);
  });

  it('the section-probe interval does not tick while hidden', async () => {
    const store = memoryStore(1000);
    const clock = fakeClock();
    spur = startSpur(catalog(), { store, now: clock.now });
    click(); // seeds the "section" probe's baseline value ("Erste Station")

    setVisibility('hidden');
    document.getElementById('h')!.textContent = 'Zweite Station'; // changes while hidden
    await clock.advance(10_000); // 10 probe intervals' worth
    await spur.flush();
    expect(await spur.read({ kinds: ['section'] })).toHaveLength(0);

    setVisibility('visible');
    await clock.advance(1100); // one probe interval
    await spur.flush();
    expect(await spur.read({ kinds: ['section'] })).toHaveLength(1);
  });

  it('record() writes even while paused; clicks stay muted', async () => {
    const store = memoryStore(1000);
    const clock = fakeClock();
    spur = startSpur(catalog(), { store, now: clock.now });
    spur.pause();
    spur.record('feedback', { text: 'zu klein' });
    click();
    await spur.flush();
    const notes = await spur.read({ events: ['feedback'] });
    expect(notes).toHaveLength(1);
    expect(notes[0].kind).toBe('custom');
    expect(notes[0].data.text).toBe('zu klein');
    expect(await spur.read({ kinds: ['click'] })).toHaveLength(0);
  });

  it('flush() runs on pagehide', async () => {
    const store = memoryStore(1000);
    const clock = fakeClock();
    // batchMs longer than the test window, so only pagehide can flush this.
    spur = startSpur(catalog({ limits: { ...catalog().limits, batchMs: 60_000 } }), { store, now: clock.now });

    click();
    expect(spur.status().buffered).toBe(1);
    window.dispatchEvent(new Event('pagehide'));
    await clock.advance(0);

    expect(spur.status().buffered).toBe(0);
    expect(await store.count()).toBe(1);
  });

  it('records a break event and tracks breakMs when tab visibility changes to hidden and back to visible', async () => {
    const store = memoryStore(1000);
    const clock = fakeClock();
    spur = startSpur(catalog(), { store, now: clock.now });

    click();
    await clock.advance(1000);
    setVisibility('hidden');
    await clock.advance(4000); // 4s break
    setVisibility('visible');
    await clock.advance(100);

    await spur.flush();
    const breakEvents = await spur.read({ events: ['break'] });
    expect(breakEvents).toHaveLength(1);
    expect(breakEvents[0].data.breakMs).toBe('4000');
    expect(breakEvents[0].data.reason).toBe('tab_hidden');

    const sessions = await store.sessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].breakMs).toBe(4000);
  });
});
