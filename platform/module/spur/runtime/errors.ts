/*
 * Error capture: window.onerror + unhandledrejection. Reused store, reused
 * export — this is what separates "the learner was stuck" from "the page
 * broke" in the struggle analysis. No React error boundary exists in this
 * app today, so React 18 rethrows and onerror sees render errors too; if a
 * boundary is added later, it must call spur.record() itself (see README).
 */
import type { ErrorInfo } from '../types';

const MESSAGE_CAP = 200;
const FRAME_CAP = 5;
const FRAME_LENGTH_CAP = 160;

function framesOf(stack: string | undefined): string[] {
  if (!stack) return [];
  return stack
    .split('\n')
    .slice(1, 1 + FRAME_CAP)
    .map((line) => line.trim().slice(0, FRAME_LENGTH_CAP));
}

function keyOf(type: string, message: string, frames: string[]): string {
  return `${type}|${message}|${frames[0] ?? ''}`;
}

export interface ErrorCapture {
  stop(): void;
}

/* onError is called once per distinct error, with the running count already
 * folded in — the caller (spur.ts) just has to queue what it is handed. */
export function captureErrors(
  root: Window,
  maxKinds: number,
  onError: (info: ErrorInfo) => void
): ErrorCapture {
  const seen = new Map<string, ErrorInfo>();

  function report(type: string, rawMessage: string, stack: string | undefined) {
    const message = rawMessage.slice(0, MESSAGE_CAP);
    const frames = framesOf(stack);
    const key = keyOf(type, message, frames);
    const existing = seen.get(key);
    if (existing) {
      existing.count++;
      return; // repeats bump the count in memory; only the first is queued
    }
    if (seen.size >= maxKinds) return; // a render loop must not flood the store
    const info: ErrorInfo = { type, message, frames, count: 1 };
    seen.set(key, info);
    onError(info);
  }

  function onWindowError(event: ErrorEvent) {
    /* Resource-loading errors (a missing font, an <img>) also reach
     * 'error' but carry no message/filename worth recording as a bug. */
    if (!event.message && !event.error) return;
    const err = event.error as Error | undefined;
    report(err?.name ?? 'Error', err?.message ?? event.message, err?.stack);
  }

  function onRejection(event: PromiseRejectionEvent) {
    const reason = event.reason as unknown;
    if (reason instanceof Error) report(reason.name, reason.message, reason.stack);
    else report('UnhandledRejection', String(reason), undefined);
  }

  root.addEventListener('error', onWindowError);
  root.addEventListener('unhandledrejection', onRejection);

  return {
    stop() {
      root.removeEventListener('error', onWindowError);
      root.removeEventListener('unhandledrejection', onRejection);
    },
  };
}
