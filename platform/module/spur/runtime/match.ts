/*
 * Click (and change) -> event. Everything here reads the DOM but never
 * writes to it and never touches IndexedDB — that split is what makes
 * spur-match.test.tsx able to test matching against the real app markup
 * without a store in the picture at all.
 *
 * No selector index, no MutationObserver: see docs discussion in spur.yaml
 * and the plan. closest() is native, the loop exits at the first match, and
 * the event rate is bounded by a human hand.
 */
import type { Catalog, EventKind, EventRule, Probe, QuizInfo } from '../types';

export interface MatchClock {
  ms(): number; // monotonic ms since session start
  activeMs(): number; // visible ms since session start
}

/* 'error' is not produced here — spur.ts builds error records directly,
 * since they bypass rule matching entirely. 'custom' is for record(). */
export type CandidateKind = Exclude<EventKind, 'error'>;

export interface MatchCandidate {
  kind: CandidateKind;
  event: string;
  data: Record<string, string>;
  context: Record<string, string>;
  dwellMs?: number;
  quiz?: QuizInfo; // only on kind 'quiz' — set by a host bridge, never by match.ts itself
}

export interface ClickOutcome {
  candidates: MatchCandidate[];
  recognized: boolean; // false only for a click that matched no rule
}

export interface Matcher {
  click(target: Element): ClickOutcome;
  /* Same rule pipeline as click(), for collect.inputs' "change" listener. */
  change(target: Element): ClickOutcome;
  /* Section probes only — the visible-only interval that closes a dwell
   * segment no click follows. */
  tick(): MatchCandidate[];
  /* Current context probe values, for a manual record() call. */
  context(): Record<string, string>;
}

const DATA_SPUR_PREFIX = 'data-spur-';

function collapseText(text: string, maxLength: number): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed.length > maxLength ? collapsed.slice(0, maxLength) : collapsed;
}

/* One upward walk collects the nearest data-spur "mark", the whole
 * data-spur-* cascade (nearest ancestor-or-self wins), and — for
 * collect.labels — the nearest aria-label/title, in a single pass. */
function walkAncestors(
  target: Element,
  depth: number,
  wantLabel: boolean
): { mark?: string; data: Record<string, string>; label?: string } {
  let mark: string | undefined;
  let label: string | undefined;
  const data: Record<string, string> = {};
  let node: Element | null = target;
  for (let i = 0; i < depth && node; i++, node = node.parentElement) {
    if (mark === undefined) {
      const own = (node as HTMLElement).dataset?.spur;
      if (own !== undefined) mark = own;
    }
    if (wantLabel && label === undefined) {
      label = node.getAttribute('aria-label') ?? node.getAttribute('title') ?? undefined;
    }
    for (const attr of Array.from(node.attributes)) {
      if (!attr.name.startsWith(DATA_SPUR_PREFIX)) continue;
      const field = attr.name.slice(DATA_SPUR_PREFIX.length);
      if (!(field in data)) data[field] = attr.value;
    }
  }
  return { mark, data, label };
}

function matchRule(rule: EventRule, mark: string | undefined, pattern: RegExp | undefined, target: Element): Element | undefined {
  if (rule.name !== undefined && rule.name !== mark) return undefined;
  if (rule.pattern !== undefined) {
    if (mark === undefined || !pattern) return undefined;
    if (!pattern.test(mark)) return undefined;
  }
  if (rule.selector === undefined) return target;
  const hit = target.closest(rule.selector);
  return hit ?? undefined;
}

function ruleData(
  rule: EventRule,
  hit: Element,
  cascade: Record<string, string>,
  textLength: number,
  label: string | undefined,
  wantLabel: boolean
): Record<string, string> {
  const data: Record<string, string> = {};
  if (wantLabel) {
    const name = collapseText(label ?? hit.textContent ?? '', textLength);
    if (name) data.label = name;
  }
  Object.assign(data, rule.data);
  for (const [field, attr] of Object.entries(rule.attrs)) {
    const owner = hit.closest(`[${attr}]`);
    const value = owner?.getAttribute(attr);
    if (value !== null && value !== undefined) data[field] = value;
  }
  for (const [field, value] of Object.entries(cascade)) data[field] = value;
  if (rule.text) data.text = collapseText(hit.textContent ?? '', textLength);
  return data;
}

function shortPath(el: Element, levels: number): string {
  const parts: string[] = [];
  let node: Element | null = el;
  for (let i = 0; i < levels && node; i++, node = node.parentElement) {
    const cls = node.className && typeof node.className === 'string' ? '.' + node.className.trim().replace(/\s+/g, '.') : '';
    parts.unshift(node.tagName.toLowerCase() + cls);
  }
  return parts.join('>');
}

function evaluateProbes(probes: Probe[], root: Document): Record<string, string> {
  const context: Record<string, string> = {};
  for (const p of probes) {
    if (p.source === 'count') {
      context[p.name] = String(root.querySelectorAll(p.selector).length);
      continue;
    }
    const el = root.querySelector(p.selector);
    if (!el) continue; // absent probe: omitted, not an empty string
    context[p.name] = p.source === 'attr' ? el.getAttribute(p.attr!) ?? '' : collapseText(el.textContent ?? '', 200);
  }
  return context;
}

export function createMatcher(catalog: Catalog, root: Document, clock: MatchClock): Matcher {
  const patterns = new Map<string, RegExp>();
  for (const rule of catalog.events) if (rule.pattern !== undefined) patterns.set(rule.id, new RegExp(rule.pattern));

  const sectionProbes = catalog.context.filter((p) => p.section);
  const sectionState = new Map<string, { value: string; sinceMs: number; sinceActiveMs: number }>();

  let lastFingerprint: { key: string; hit: Element; ms: number } | undefined;

  function findRule(mark: string | undefined, target: Element): { rule: EventRule; hit: Element } | undefined {
    for (const rule of catalog.events) {
      const hit = matchRule(rule, mark, patterns.get(rule.id), target);
      if (hit) return { rule, hit };
    }
    return undefined;
  }

  /* Section-change candidates precede whatever triggered the sample: a
   * dwell segment closes the instant its value changes, not on the next
   * click, so ordering matters for a reader reconstructing the timeline. */
  function sectionCandidates(context: Record<string, string>): MatchCandidate[] {
    const out: MatchCandidate[] = [];
    for (const probe of sectionProbes) {
      const value = context[probe.name];
      if (value === undefined) continue;
      const prev = sectionState.get(probe.name);
      if (prev === undefined) {
        sectionState.set(probe.name, { value, sinceMs: clock.ms(), sinceActiveMs: clock.activeMs() });
        continue;
      }
      if (prev.value === value) continue;
      out.push({
        kind: 'section',
        event: probe.name,
        data: { from: prev.value, to: value },
        context,
        dwellMs: clock.activeMs() - prev.sinceActiveMs,
      });
      sectionState.set(probe.name, { value, sinceMs: clock.ms(), sinceActiveMs: clock.activeMs() });
    }
    return out;
  }

  /* Drops an event whose predecessor is the same rule, within debounceMs,
   * and whose hit element contains or is contained by this one — what stops
   * a label-wrapped checkbox (.schalter) from double-counting one toggle. */
  function isDuplicate(key: string, hit: Element): boolean {
    if (!lastFingerprint) return false;
    if (lastFingerprint.key !== key) return false;
    if (clock.ms() - lastFingerprint.ms > catalog.limits.debounceMs) return false;
    return lastFingerprint.hit.contains(hit) || hit.contains(lastFingerprint.hit);
  }

  function process(target: Element, kind: 'click' | 'value'): ClickOutcome {
    const wantLabel = catalog.collect.labels;
    const { mark, data: cascade, label } = walkAncestors(target, catalog.limits.depth, wantLabel);
    const found = findRule(mark, target);
    const context = evaluateProbes(catalog.context, root);
    const candidates = sectionCandidates(context);

    if (!found) {
      if (catalog.collect.unknown) {
        candidates.push({
          kind,
          event: '?',
          data: { path: shortPath(target, 3) },
          context,
        });
      }
      return { candidates, recognized: false };
    }

    const { rule, hit } = found;
    const key = `${kind}:${rule.id}`;
    if (isDuplicate(key, hit)) return { candidates: [], recognized: true };
    lastFingerprint = { key, hit, ms: clock.ms() };

    const data = ruleData(rule, hit, cascade, catalog.limits.textLength, label, wantLabel);
    if (kind === 'value' && isFormField(target)) {
      data.field = target.getAttribute('aria-label') ?? data.field ?? '';
      data.value = collapseText(String((target as HTMLInputElement).value ?? ''), catalog.limits.textLength);
    }
    candidates.push({ kind, event: rule.id, data, context });
    return { candidates, recognized: true };
  }

  return {
    click(target) {
      return process(target, 'click');
    },
    change(target) {
      return process(target, 'value');
    },
    tick() {
      return sectionCandidates(evaluateProbes(catalog.context, root));
    },
    context() {
      return evaluateProbes(catalog.context, root);
    },
  };
}

function isFormField(el: Element): el is HTMLInputElement {
  return el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
}
