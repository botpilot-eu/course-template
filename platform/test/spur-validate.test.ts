/* Validation of spur.yaml: valid shapes pass with defaults applied, every error class throws speakingly. */
import { describe, expect, it } from 'vitest';
import { validate } from '@modul/spur/validate';

const validConfig = {
  spur: 1,
  app: 'test-app',
  events: [{ id: 'click', description: 'Any click', selector: 'button' }],
};

describe('validate', () => {
  it('accepts a minimal config and fills in defaults', () => {
    const catalog = validate('spur.yaml', validConfig);
    expect(catalog.app).toBe('test-app');
    expect(catalog.storage).toEqual({ db: 'spur', maxEvents: 4000 });
    expect(catalog.collect.clicks).toBe(true);
    expect(catalog.collect.inputs).toBe(false);
    expect(catalog.collect.labels).toBe(false);
    expect(catalog.limits.depth).toBe(12);
    expect(catalog.context).toEqual([]);
    expect(catalog.events).toHaveLength(1);
  });

  it('accepts collect.labels: yes', () => {
    const catalog = validate('spur.yaml', { ...validConfig, collect: { labels: 'yes' } });
    expect(catalog.collect.labels).toBe(true);
  });

  it('rejects collect.labels with a non yes/no value', () => {
    expect(() => validate('spur.yaml', { ...validConfig, collect: { labels: 'vielleicht' } })).toThrow(
      /"yes" or "no"/
    );
  });

  it('throws when spur: is not 1', () => {
    expect(() => validate('spur.yaml', { ...validConfig, spur: 2 })).toThrow(/"spur:" must be 1/);
  });

  it('throws on missing app', () => {
    expect(() => validate('spur.yaml', { ...validConfig, app: undefined })).toThrow(/required field "app"/);
  });

  it('throws on an unknown top-level key with a suggestion', () => {
    expect(() => validate('spur.yaml', { ...validConfig, colect: {} })).toThrow(/did you mean "collect"/);
  });

  it('throws on an unknown key with no close match', () => {
    expect(() => validate('spur.yaml', { ...validConfig, wobble: {} })).toThrow(/unknown key "wobble"/);
  });

  it('throws when events: is missing or empty', () => {
    expect(() => validate('spur.yaml', { ...validConfig, events: [] })).toThrow(/"events:" needs at least one/);
  });

  it('throws on a missing event description', () => {
    const cfg = { ...validConfig, events: [{ id: 'x', selector: 'button' }] };
    expect(() => validate('spur.yaml', cfg)).toThrow(/required field "description"/);
  });

  it('throws on a duplicate event id', () => {
    const rule = { id: 'x', description: 'X', selector: 'button' };
    expect(() => validate('spur.yaml', { ...validConfig, events: [rule, rule] })).toThrow(/used twice/);
  });

  it('throws on an invalid regex pattern', () => {
    const cfg = { ...validConfig, events: [{ id: 'x', description: 'X', pattern: '(' }] };
    expect(() => validate('spur.yaml', cfg)).toThrow(/not a valid regular expression/);
  });

  it('defaults a matcher-less rule to name: <id>', () => {
    const cfg = { ...validConfig, events: [{ id: 'answer', description: 'X' }] };
    const catalog = validate('spur.yaml', cfg);
    expect(catalog.events[0].name).toBe('answer');
  });

  it('rejects yes/no fields with another value', () => {
    expect(() => validate('spur.yaml', { ...validConfig, collect: { clicks: 'maybe' } })).toThrow(/"yes" or "no"/);
  });

  it('requires exactly one source on a context probe', () => {
    const cfg = { ...validConfig, context: { station: { selector: '.reiter' } } };
    expect(() => validate('spur.yaml', cfg)).toThrow(/exactly one of/);
  });

  it('rejects a context probe with two sources', () => {
    const cfg = { ...validConfig, context: { station: { selector: '.reiter', text: 'yes', count: 'yes' } } };
    expect(() => validate('spur.yaml', cfg)).toThrow(/exactly one of/);
  });

  it('throws when an event id is not a valid slug', () => {
    const cfg = { ...validConfig, events: [{ id: 'Not Ok', description: 'X', selector: 'button' }] };
    expect(() => validate('spur.yaml', cfg)).toThrow(/must match/);
  });
});
