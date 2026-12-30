import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

const loaderCode = `
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const projectRoot = ${JSON.stringify(process.cwd())};

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const rel = specifier.slice(2);
    const base = path.join(projectRoot, 'src', rel);
    const candidates = [base + '.ts', base + '.tsx', path.join(base, 'index.ts'), base];
    for (const c of candidates) {
      if (existsSync(c)) {
        return nextResolve(pathToFileURL(c).href, context);
      }
    }
  }
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !specifier.endsWith('.ts') && !specifier.endsWith('.js') && !specifier.endsWith('.mjs')) {
    const parentDir = context.parentURL ? path.dirname(fileURLToPath(context.parentURL)) : projectRoot;
    const base = path.resolve(parentDir, specifier);
    for (const ext of ['.ts', '.tsx', '/index.ts']) {
      if (existsSync(base + ext)) {
        return nextResolve(pathToFileURL(base + ext).href, context);
      }
    }
  }
  return nextResolve(specifier, context);
}
`;

register('data:text/javascript,' + encodeURIComponent(loaderCode), pathToFileURL('./'));
