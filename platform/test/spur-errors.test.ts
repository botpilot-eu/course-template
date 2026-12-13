/*
 * captureErrors(): window.onerror + unhandledrejection, deduplicated by
 * (type, message, first frame) and capped per session — a render loop must
 * not flood the store. Verified live in the real app too (see spur/README.md);
 * this file pins the exact counting/capping behaviour.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureErrors } from '@modul/spur/runtime/errors';

let capture: { stop(): void } | undefined;

/* A plain object shaped like an Error, not a real `new Error(...)`: jsdom
 * gives a genuine Error dispatched via a window 'error' event special
 * uncaught-exception handling of its own, which would surface as a false
 * "unhandled error" in the test run regardless of whether errors.ts's
 * listener is even attached. errors.ts only reads name/message/stack, so a
 * plain object serves identically without that side effect. */
function fireError(message: string, stack?: string) {
  const error = { name: 'Error', message, stack };
  window.dispatchEvent(Object.assign(new Event('error'), { message, error }));
}

function fireRejection(reason: unknown) {
  window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));
}

describe('captureErrors', () => {
  afterEach(() => {
    capture?.stop();
    capture = undefined;
  });

  it('reports the first occurrence of a distinct error', () => {
    const seen: unknown[] = [];
    capture = captureErrors(window, 20, (info) => seen.push(info));
    fireError('boom', 'Error: boom\n  at f (a.js:1:1)');
    expect(seen).toEqual([{ type: 'Error', message: 'boom', frames: ['at f (a.js:1:1)'], count: 1 }]);
  });

  it('folds repeats of the same (type, message, first frame) into one record, bumping count', () => {
    const seen: { count: number }[] = [];
    capture = captureErrors(window, 20, (info) => seen.push(info));
    const stack = 'Error: boom\n  at f (a.js:1:1)';
    fireError('boom', stack);
    fireError('boom', stack);
    fireError('boom', stack);
    expect(seen).toHaveLength(1); // onError is only called once — the caller mutates in place
    expect(seen[0].count).toBe(3);
  });

  it('treats a different first frame as a distinct error', () => {
    const seen: unknown[] = [];
    capture = captureErrors(window, 20, (info) => seen.push(info));
    fireError('boom', 'Error: boom\n  at f (a.js:1:1)');
    fireError('boom', 'Error: boom\n  at g (b.js:2:2)');
    expect(seen).toHaveLength(2);
  });

  it('caps at maxKinds distinct errors per session', () => {
    const seen: unknown[] = [];
    capture = captureErrors(window, 2, (info) => seen.push(info));
    fireError('a', 'Error: a\n  at f (a.js:1:1)');
    fireError('b', 'Error: b\n  at f (a.js:1:1)');
    fireError('c', 'Error: c\n  at f (a.js:1:1)'); // third distinct kind, dropped
    expect(seen).toHaveLength(2);
  });

  it('captures unhandled promise rejections with an Error reason', () => {
    const seen: unknown[] = [];
    capture = captureErrors(window, 20, (info) => seen.push(info));
    const reason = new Error('rejected');
    reason.stack = 'Error: rejected\n  at h (c.js:3:3)';
    fireRejection(reason);
    expect(seen).toEqual([{ type: 'Error', message: 'rejected', frames: ['at h (c.js:3:3)'], count: 1 }]);
  });

  it('captures a non-Error rejection reason as a string message', () => {
    const seen: { type: string; message: string }[] = [];
    capture = captureErrors(window, 20, (info) => seen.push(info));
    fireRejection('just a string reason');
    expect(seen[0]).toMatchObject({ type: 'UnhandledRejection', message: 'just a string reason' });
  });

  it('ignores resource-loading errors (no message, no error object)', () => {
    const seen: unknown[] = [];
    capture = captureErrors(window, 20, (info) => seen.push(info));
    window.dispatchEvent(Object.assign(new Event('error'), { message: '', error: undefined }));
    expect(seen).toHaveLength(0);
  });

  it('caps the message length and the number of frames', () => {
    const seen: { message: string; frames: string[] }[] = [];
    capture = captureErrors(window, 20, (info) => seen.push(info));
    const longMessage = 'x'.repeat(500);
    const manyFrames = Array.from({ length: 10 }, (_, i) => `  at f${i} (a.js:${i}:1)`).join('\n');
    fireError(longMessage, `Error: ${longMessage}\n${manyFrames}`);
    expect(seen[0].message.length).toBe(200);
    expect(seen[0].frames.length).toBe(5);
  });

  it('stop() detaches both listeners', () => {
    /* Dispatching a bare "error" event with nothing attached to observe it
     * has its own jsdom default-action side effect (an unhandled-error
     * report unrelated to errors.ts), so this checks the unsubscription
     * directly via addEventListener/removeEventListener instead of firing
     * a live event into an empty room. */
    const added = new Set<string>();
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    capture = captureErrors(window, 20, () => {});
    for (const call of addSpy.mock.calls) added.add(call[0] as string);
    capture.stop();
    const removed = new Set(removeSpy.mock.calls.map((call) => call[0] as string));

    expect(added).toEqual(new Set(['error', 'unhandledrejection']));
    expect(removed).toEqual(added);
    addSpy.mockRestore();
    removeSpy.mockRestore();
  });

});
