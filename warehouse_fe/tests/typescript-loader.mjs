import { readFileSync, existsSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));

export async function resolve(specifier, context, nextResolve) {
  if (
    specifier === 'react' &&
    context.parentURL?.startsWith(pathToFileURL(root).href) &&
    /\.(ts|tsx)$/.test(context.parentURL)
  ) {
    return {
      url: new URL('./helpers/react-runtime.mjs', import.meta.url).href,
      shortCircuit: true,
    };
  }
  // Next's bundler resolves this public entrypoint without an extension; native ESM needs it.
  if (['next/navigation', 'next/image', 'next/link'].includes(specifier)) {
    return nextResolve(`${specifier}.js`, context);
  }
  if (specifier.startsWith('@/') || specifier.startsWith('.')) {
    const candidate = specifier.startsWith('@/')
      ? pathToFileURL(resolvePath(root, specifier.slice(2)))
      : new URL(specifier, context.parentURL);
    for (const extension of ['', '.ts', '.tsx', '/index.ts']) {
      const url = `${candidate.href}${extension}`;
      if (existsSync(fileURLToPath(url)) && /\.(ts|tsx)$/.test(url)) {
        return { url, shortCircuit: true };
      }
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (/\.(ts|tsx)$/.test(url) && url.startsWith(pathToFileURL(root).href)) {
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
      fileName: fileURLToPath(url),
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
