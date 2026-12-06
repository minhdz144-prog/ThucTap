import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
const raw = process.env.TEST_DATABASE_URL;
if (!raw)
  throw new Error(
    'Set TEST_DATABASE_URL to a dedicated local PostgreSQL database ending in _test.',
  );
const url = new URL(raw);
if (
  !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
  !url.pathname.endsWith('_test')
)
  throw new Error(
    'Integration tests only allow a dedicated local database ending in _test.',
  );
const env = {
  ...process.env,
  DATABASE_URL: raw,
  ACCESS_TOKEN_SECRET: randomUUID(),
  REFRESH_TOKEN_SECRET: randomUUID(),
};
for (const args of [
  ['prisma', 'migrate', 'deploy'],
  ['jest', '--config', 'test/jest-workflows.json', '--runInBand'],
]) {
  const result = spawnSync(
    process.execPath,
    [
      args[0] === 'prisma'
        ? 'node_modules/prisma/build/index.js'
        : 'node_modules/jest/bin/jest.js',
      ...args.slice(1),
    ],
    { env, stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
