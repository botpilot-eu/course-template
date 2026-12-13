/*
 * spurPlugin() — the Vite integration. It never touches application code; it
 * only turns spur.yaml into a typed virtual module and writes the committed
 * metafile. Sits next to vite.config.ts's own `yamlAlsModul` plugin.
 *
 * Validating inside `load` (not `buildStart`) is what makes dev good: a bad
 * spur.yaml surfaces in the browser's error overlay with file and message,
 * exactly like a bad tab.yaml does today (see src/inhalt/lade.ts).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import { compile } from './compile';

const VIRTUAL_ID = 'spur:catalog';
const RESOLVED_ID = '\0' + VIRTUAL_ID;

export interface SpurPluginOptions {
  file?: string; // default 'spur.yaml', relative to Vite's root
  meta?: string; // default 'spur.meta.json', relative to Vite's root
}

export function spurPlugin(options: SpurPluginOptions = {}): Plugin {
  const fileName = options.file ?? 'spur.yaml';
  const metaName = options.meta ?? 'spur.meta.json';

  let root = process.cwd();
  let command: 'build' | 'serve' = 'serve';
  let yamlPath = resolve(root, fileName);
  let metaPath = resolve(root, metaName);
  let pendingMetaText: string | undefined;

  function packageVersion(): string {
    try {
      const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf-8')) as { version?: string };
      return pkg.version ?? 'dev';
    } catch {
      return 'dev';
    }
  }

  return {
    name: 'spur-catalog',

    configResolved(config) {
      root = config.root;
      command = config.command === 'build' ? 'build' : 'serve';
      yamlPath = resolve(root, fileName);
      metaPath = resolve(root, metaName);
    },

    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
      return null;
    },

    load(id) {
      if (id !== RESOLVED_ID) return null;
      this.addWatchFile(yamlPath);

      if (!existsSync(yamlPath)) {
        this.error(`${fileName} does not exist — create it or pass a different "file" option to spurPlugin().`);
      }
      const text = readFileSync(yamlPath, 'utf-8');

      let result;
      try {
        result = compile(text, fileName, { version: packageVersion(), language: process.env.SPRACHE ?? 'default' });
      } catch (e) {
        this.error((e as Error).message);
      }

      /* Only rewrite when the content actually differs, so a `vite dev`
       * session does not loop: writing the file would otherwise retrigger
       * the watcher that reads it. */
      const existing = existsSync(metaPath) ? readFileSync(metaPath, 'utf-8') : undefined;
      if (result.metaText !== existing) {
        if (command === 'serve') {
          /* Deferred to after `load` resolves — writing synchronously here
           * still risks re-entering the watcher inside the same tick. */
          pendingMetaText = result.metaText;
        } else {
          writeFileSync(metaPath, result.metaText);
        }
      }

      return `export default ${JSON.stringify(result.catalog)};\n`;
    },

    configureServer(server: ViteDevServer) {
      server.watcher.on('change', (changed) => {
        if (changed !== yamlPath) return;
        if (pendingMetaText !== undefined) {
          writeFileSync(metaPath, pendingMetaText);
          pendingMetaText = undefined;
        }
      });
    },

    handleHotUpdate({ file, server }) {
      if (file !== yamlPath) return;
      const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
      if (mod) server.moduleGraph.invalidateModule(mod);
      /* Listeners in runtime/spur.ts attach at module scope; a partial HMR
       * update would leave stale ones bound, so a full reload is the honest
       * answer whenever the config itself changes. */
      server.ws.send({ type: 'full-reload' });
      return [];
    },

    generateBundle() {
      if (command !== 'build') return;
      if (!existsSync(yamlPath)) return;
      const text = readFileSync(yamlPath, 'utf-8');
      const { metaText } = compile(text, fileName, { version: packageVersion(), language: process.env.SPRACHE ?? 'default' });
      this.emitFile({ type: 'asset', fileName: metaName, source: metaText });
    },
  };
}
