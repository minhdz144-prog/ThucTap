import { register } from 'node:module';

await import('./storage.mjs');

// Use the installed TypeScript compiler and Node's test runner; no extra test dependency.
register('./typescript-loader.mjs', import.meta.url);
