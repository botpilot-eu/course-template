/*
 * compile() turns spur.yaml's text into a validated Catalog plus the text of
 * the committed metafile (spur.meta.json). Pure Node, no Vite: build/plugin.ts
 * calls this from inside a Rollup hook, build/cli.mjs calls it standalone for
 * apps without Vite, and the tests call it directly against the real file.
 */
import yaml from 'js-yaml';
import { validate } from '../validate';
import type { Catalog } from '../types';

export interface CompileOptions {
  version?: string; // package.json version; default 'dev'
  language?: string; // SPRACHE env value; default 'default'
}

export interface CompileResult {
  catalog: Catalog;
  metaText: string;
}

/* FNV-1a, 32 bit — small, dependency-free, plenty for "did this config
 * change", which is all the checksum is asked to answer. */
function checksumOf(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function compile(yamlText: string, path: string, options: CompileOptions = {}): CompileResult {
  const raw = yaml.load(yamlText, { filename: path });
  const validated = validate(path, raw);

  /* The checksum covers exactly what validate() produced — deterministic
   * for the same spur.yaml text, independent of metaText's formatting. */
  const checksum = checksumOf(JSON.stringify(validated));
  const version = options.version ?? 'dev';
  const language = options.language ?? 'default';
  const build = `${version}-${language}-${checksum}`;

  const catalog: Catalog = { ...validated, build, checksum };

  /* Pretty-printed, no timestamp, fixed key order (object literals below,
   * never a spread of arbitrary iteration order) — so it is deterministic
   * and worth committing: a PR that changes what is tracked shows up as a
   * reviewable diff of ids and descriptions. */
  const meta = {
    spur: catalog.spur,
    app: catalog.app,
    checksum: catalog.checksum,
    storage: catalog.storage,
    collect: catalog.collect,
    limits: catalog.limits,
    context: catalog.context.map((p) => ({
      name: p.name,
      selector: p.selector,
      source: p.source,
      attr: p.attr,
      section: p.section,
    })),
    events: catalog.events.map((e) => ({
      id: e.id,
      description: e.description,
      name: e.name,
      pattern: e.pattern,
      selector: e.selector,
      text: e.text,
      data: e.data,
      attrs: e.attrs,
    })),
  };
  const metaText = JSON.stringify(meta, null, 2) + '\n';

  return { catalog, metaText };
}
