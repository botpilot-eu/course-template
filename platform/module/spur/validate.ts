/*
 * Validation of spur.yaml — handwritten, English messages, in the style of
 * src/inhalt/schema.ts (InhaltsFehler there, SpurError here). Runs at build
 * time (build/compile.ts) and in tests over the real spur.yaml; never ships
 * to the browser — nothing in runtime/ imports this file.
 *
 * Unknown keys are a hard error, deliberately stricter than schema.ts, which
 * ignores them: a typo in the content DSL shows up as a missing paragraph, a
 * typo here shows up as silently no data for three weeks.
 */
import {
  SpurError,
  type Catalog,
  type CollectConfig,
  type EventRule,
  type LimitsConfig,
  type Probe,
  type StorageConfig,
} from './types';

export type ValidatedCatalog = Omit<Catalog, 'build' | 'checksum'>;

const DEFAULT_STORAGE: StorageConfig = { db: 'spur', maxEvents: 4000 };
const DEFAULT_COLLECT: CollectConfig = {
  clicks: true,
  inputs: false,
  errors: true,
  unknown: false,
  device: false,
  labels: false,
};
const DEFAULT_LIMITS: LimitsConfig = {
  depth: 12,
  textLength: 60,
  batch: 20,
  batchMs: 500,
  debounceMs: 25,
  probeMs: 2000,
  errorKinds: 20,
};

const MAX_RECOMMENDED_RULES = 40;
const MAX_RECOMMENDED_PROBES = 8;

/* ---- small helpers, matching src/inhalt/schema.ts's vocabulary ---- */

function object(path: string, value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new SpurError(path, `${what} must be a YAML object`);
  return value as Record<string, unknown>;
}

function requiredString(path: string, o: Record<string, unknown>, field: string): string {
  const v = o[field];
  if (typeof v !== 'string' || v.trim() === '')
    throw new SpurError(path, `required field "${field}" is missing or not text`);
  return v;
}

function optionalString(o: Record<string, unknown>, field: string): string | undefined {
  return o[field] === undefined ? undefined : String(o[field]);
}

/* spur.yaml says yes/no; true/false is accepted too. */
function yesNo(path: string, o: Record<string, unknown>, field: string, fallback: boolean): boolean {
  const v = o[field];
  if (v === undefined) return fallback;
  if (v === 'yes' || v === true) return true;
  if (v === 'no' || v === false) return false;
  throw new SpurError(path, `field "${field}" must be "yes" or "no", not ${JSON.stringify(v)}`);
}

function positiveInt(path: string, o: Record<string, unknown>, field: string, fallback: number): number {
  const v = o[field];
  if (v === undefined) return fallback;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1)
    throw new SpurError(path, `field "${field}" must be a whole number of at least 1, not ${JSON.stringify(v)}`);
  return v;
}

function editDistance1(a: string, b: string): boolean {
  if (a === b) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    edits++;
    if (edits > 1) return false;
    if (a.length === b.length) { i++; j++; }
    else if (a.length > b.length) i++;
    else j++;
  }
  return true;
}

function checkUnknownKeys(path: string, o: Record<string, unknown>, known: string[]): void {
  for (const key of Object.keys(o)) {
    if (known.includes(key)) continue;
    const guess = known.find((k) => editDistance1(key, k));
    throw new SpurError(
      path,
      `unknown key "${key}"` + (guess ? ` — did you mean "${guess}"?` : ` — known keys: ${known.join(', ')}`)
    );
  }
}

function validRegex(path: string, field: string, source: string): void {
  try {
    // eslint-disable-next-line no-new
    new RegExp(source);
  } catch (e) {
    throw new SpurError(path, `"${field}:" is not a valid regular expression: ${(e as Error).message}`);
  }
}

/* ---- sections ---- */

function validateStorage(path: string, raw: unknown): StorageConfig {
  if (raw === undefined) return { ...DEFAULT_STORAGE };
  const o = object(path, raw, '"storage:"');
  checkUnknownKeys(path, o, ['db', 'max_events']);
  return {
    db: o.db === undefined ? DEFAULT_STORAGE.db : requiredString(path, o, 'db'),
    maxEvents: positiveInt(path, o, 'max_events', DEFAULT_STORAGE.maxEvents),
  };
}

function validateCollect(path: string, raw: unknown): CollectConfig {
  if (raw === undefined) return { ...DEFAULT_COLLECT };
  const o = object(path, raw, '"collect:"');
  checkUnknownKeys(path, o, ['clicks', 'inputs', 'errors', 'unknown', 'device', 'labels']);
  return {
    clicks: yesNo(path, o, 'clicks', DEFAULT_COLLECT.clicks),
    inputs: yesNo(path, o, 'inputs', DEFAULT_COLLECT.inputs),
    errors: yesNo(path, o, 'errors', DEFAULT_COLLECT.errors),
    unknown: yesNo(path, o, 'unknown', DEFAULT_COLLECT.unknown),
    device: yesNo(path, o, 'device', DEFAULT_COLLECT.device),
    labels: yesNo(path, o, 'labels', DEFAULT_COLLECT.labels),
  };
}

function validateLimits(path: string, raw: unknown): LimitsConfig {
  if (raw === undefined) return { ...DEFAULT_LIMITS };
  const o = object(path, raw, '"limits:"');
  checkUnknownKeys(path, o, [
    'depth', 'text_length', 'batch', 'batch_ms', 'debounce_ms', 'probe_ms', 'error_kinds',
  ]);
  return {
    depth: positiveInt(path, o, 'depth', DEFAULT_LIMITS.depth),
    textLength: positiveInt(path, o, 'text_length', DEFAULT_LIMITS.textLength),
    batch: positiveInt(path, o, 'batch', DEFAULT_LIMITS.batch),
    batchMs: positiveInt(path, o, 'batch_ms', DEFAULT_LIMITS.batchMs),
    debounceMs: positiveInt(path, o, 'debounce_ms', DEFAULT_LIMITS.debounceMs),
    probeMs: positiveInt(path, o, 'probe_ms', DEFAULT_LIMITS.probeMs),
    errorKinds: positiveInt(path, o, 'error_kinds', DEFAULT_LIMITS.errorKinds),
  };
}

function validateContext(path: string, raw: unknown): Probe[] {
  if (raw === undefined) return [];
  const o = object(path, raw, '"context:"');
  const names = Object.keys(o);
  if (names.length > MAX_RECOMMENDED_PROBES)
    // eslint-disable-next-line no-console
    console.warn(`${path}: "context:" has ${names.length} probes — more than ${MAX_RECOMMENDED_PROBES} run on every event and add up.`);
  return names.map((name) => {
    const probePath = `${path} (context "${name}")`;
    const po = object(probePath, o[name], `context probe "${name}"`);
    checkUnknownKeys(probePath, po, ['selector', 'attr', 'text', 'count', 'section']);
    const selector = requiredString(probePath, po, 'selector');
    const wantsAttr = po.attr !== undefined;
    const wantsText = yesNo(probePath, po, 'text', false);
    const wantsCount = yesNo(probePath, po, 'count', false);
    const chosen = [wantsAttr, wantsText, wantsCount].filter(Boolean).length;
    if (chosen !== 1)
      throw new SpurError(probePath, 'exactly one of "attr:", "text: yes" or "count: yes" is required');
    return {
      name,
      selector,
      source: wantsAttr ? 'attr' : wantsText ? 'text' : 'count',
      attr: wantsAttr ? String(po.attr) : undefined,
      section: yesNo(probePath, po, 'section', false),
    };
  });
}

const SLUG = /^[a-z0-9-]+$/;

function validateEvent(path: string, raw: unknown, index: number, seenIds: Map<string, number>): EventRule {
  const rulePath = `${path} (event ${index + 1})`;
  const o = object(rulePath, raw, 'an event rule');
  checkUnknownKeys(rulePath, o, ['id', 'description', 'name', 'pattern', 'selector', 'text', 'data', 'attrs']);

  const id = requiredString(rulePath, o, 'id');
  if (!SLUG.test(id))
    throw new SpurError(rulePath, `"id: ${id}" must match [a-z0-9-]+`);
  if (seenIds.has(id))
    throw new SpurError(path, `event id "${id}" used twice (event ${seenIds.get(id)! + 1} and event ${index + 1})`);
  seenIds.set(id, index);

  const namedPath = `${path} (event ${index + 1} "${id}")`;
  const description = requiredString(namedPath, o, 'description');

  const name = optionalString(o, 'name');
  const pattern = optionalString(o, 'pattern');
  if (pattern !== undefined) validRegex(namedPath, 'pattern', pattern);
  const selector = optionalString(o, 'selector');

  const data: Record<string, string> = {};
  if (o.data !== undefined) {
    const d = object(namedPath, o.data, '"data:"');
    for (const [k, v] of Object.entries(d)) data[k] = String(v);
  }
  const attrs: Record<string, string> = {};
  if (o.attrs !== undefined) {
    const a = object(namedPath, o.attrs, '"attrs:"');
    for (const [k, v] of Object.entries(a)) attrs[k] = String(v);
  }

  return {
    id,
    description,
    name: name ?? (pattern === undefined && selector === undefined ? id : undefined),
    pattern,
    selector,
    text: yesNo(namedPath, o, 'text', false),
    data,
    attrs,
  };
}

/* Warn (not error — this is advisory) when a later rule's selector is a
 * strict suffix of an earlier one: the classic ".knopf" before
 * ".knopf.stark" mistake, which silently starves the later rule. */
function warnShadowedSelectors(path: string, events: EventRule[]): void {
  for (let i = 0; i < events.length; i++) {
    const early = events[i].selector;
    if (!early) continue;
    for (let j = i + 1; j < events.length; j++) {
      const later = events[j].selector;
      if (later && later !== early && later.endsWith(early)) {
        // eslint-disable-next-line no-console
        console.warn(
          `${path}: event "${events[i].id}" (selector "${early}") is tried before "${events[j].id}" ` +
            `(selector "${later}") — the earlier, broader selector may shadow the later one.`
        );
      }
    }
  }
}

export function validate(path: string, raw: unknown): ValidatedCatalog {
  const o = object(path, raw, 'spur.yaml');
  checkUnknownKeys(path, o, ['spur', 'app', 'storage', 'collect', 'limits', 'context', 'events']);

  if (o.spur !== 1) throw new SpurError(path, `"spur:" must be 1, not ${JSON.stringify(o.spur)}`);
  const app = requiredString(path, o, 'app');

  const storage = validateStorage(path, o.storage);
  const collect = validateCollect(path, o.collect);
  const limits = validateLimits(path, o.limits);
  const context = validateContext(path, o.context);

  if (!Array.isArray(o.events) || o.events.length === 0)
    throw new SpurError(path, '"events:" needs at least one entry');
  const seenIds = new Map<string, number>();
  const events = o.events.map((e, i) => validateEvent(path, e, i, seenIds));
  for (const rule of events) {
    if (rule.name === undefined && rule.pattern === undefined && rule.selector === undefined)
      throw new SpurError(
        `${path} (event "${rule.id}")`,
        'a rule needs at least one of "name:", "pattern:" or "selector:"'
      );
  }
  if (events.length > MAX_RECOMMENDED_RULES)
    // eslint-disable-next-line no-console
    console.warn(`${path}: ${events.length} event rules — more than ${MAX_RECOMMENDED_RULES} adds up per click; consider trimming or merging.`);
  warnShadowedSelectors(path, events);

  return { spur: 1, app, storage, collect, limits, context, events };
}
