#!/usr/bin/env node
/*
 * For apps without Vite: reads spur.yaml, writes spur.catalog.json (feed it
 * to startSpur() however your bundler prefers, e.g. a JSON import) and
 * spur.meta.json (the committed, human-reviewable metafile). This is what
 * makes the spur/ folder reusable outside this repo — copy the folder,
 * point this at your spur.yaml, wire startSpur(catalog) into your app.
 *
 * compile.ts is TypeScript, and plain Node (this was written against v20)
 * has no built-in loader for it, so this script bundles it through esbuild
 * first — the one thing it needs that a bare Node script can't do itself.
 * Almost every modern JS toolchain already depends on esbuild transitively
 * (Vite, many webpack/rollup setups); if yours doesn't, `npm i -D esbuild`.
 *
 * Usage: node spur/build/cli.mjs [spur.yaml] [--version=1.2.3] [--language=en]
 */
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));

async function loadCompile() {
  const { build } = await import('esbuild').catch(() => {
    throw new Error(
      'spur/build/cli.mjs needs esbuild to run compile.ts under plain Node. ' +
        'Install it with `npm i -D esbuild` (most bundler toolchains already have it).'
    );
  });
  /* Written inside spur/build/, not the OS tmpdir: the bundle keeps
   * "js-yaml" external (no point inlining a dependency the host already
   * has), and Node resolves that bare specifier relative to the importing
   * file's own node_modules lookup — which only finds it here. */
  const outfile = resolve(here, `.spur-compile-${randomUUID()}.mjs`);
  await build({
    entryPoints: [resolve(here, 'compile.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    external: ['js-yaml'],
  });
  try {
    return (await import(pathToFileURL(outfile).href)).compile;
  } finally {
    rmSync(outfile, { force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const positional = args.filter((a) => !a.startsWith('--'));
  const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));

  const yamlPath = resolve(process.cwd(), positional[0] ?? 'spur.yaml');
  const text = readFileSync(yamlPath, 'utf-8');

  const compile = await loadCompile();
  const { catalog, metaText } = compile(text, yamlPath, { version: flags.version, language: flags.language });

  writeFileSync(resolve(process.cwd(), 'spur.catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
  writeFileSync(resolve(process.cwd(), 'spur.meta.json'), metaText);

  // eslint-disable-next-line no-console
  console.log(`spur: wrote spur.catalog.json and spur.meta.json from ${yamlPath} (${catalog.events.length} events)`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(`spur: ${err.message}`);
  process.exitCode = 1;
});
