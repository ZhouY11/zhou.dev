import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { normalizePath, type Plugin } from 'vite';

import { resolveColors } from './resolve.ts';

const id = 'virtual:site-colors';
const resolvedId = '\0' + id;
const file = normalizePath(fileURLToPath(new URL('../../src/styles/tokens.css', import.meta.url)));

export function siteColors(): Plugin {
  return {
    name: 'site-colors',
    resolveId(source) {
      if (source === id) return resolvedId;
    },
    async load(source) {
      if (source !== resolvedId) return;
      this.addWatchFile(file);
      const colors = resolveColors(await readFile(file, 'utf8'), file);
      return Object.entries(colors)
        .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`)
        .join('\n');
    },
    hotUpdate({ file: changed, modules }) {
      if (normalizePath(changed) !== file) return;
      // Keep the native CSS update and refresh consumers in each Vite environment.
      const colors = this.environment.moduleGraph.getModuleById(resolvedId);
      if (colors && !modules.includes(colors)) return [...modules, colors];
    },
  };
}
