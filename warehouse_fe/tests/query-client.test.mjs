import assert from 'node:assert/strict';
import test from 'node:test';
import axios from 'axios';
import { createQueryClient, shouldRetryQuery } from '@/lib/query-client';

function httpError(status) {
  return new axios.AxiosError('failure', 'ERR_BAD_RESPONSE', undefined, undefined, { status });
}

test('TanStack global retry policy caps retries at 2 and excludes permanent errors and cancellations', () => {
  const client = createQueryClient();
  try {
    const options = client.getDefaultOptions();
    assert.equal(options.queries.retry, shouldRetryQuery);
    assert.equal(options.mutations.retry, false);
    assert.equal(options.queries.retryDelay(0), 1000);
    assert.equal(options.queries.retryDelay(1), 2000);
    for (const error of [new Error('offline'), httpError(408), httpError(429), httpError(503)]) {
      assert.equal(shouldRetryQuery(0, error), true);
      assert.equal(shouldRetryQuery(1, error), true);
      assert.equal(shouldRetryQuery(2, error), false);
    }
    for (const status of [400, 401, 403, 404, 409, 422])
      assert.equal(shouldRetryQuery(0, httpError(status)), false);
    assert.equal(shouldRetryQuery(0, new axios.CanceledError()), false);
    assert.equal(shouldRetryQuery(0, new DOMException('Aborted', 'AbortError')), false);
  } finally {
    client.clear();
  }
});

test('server query clients keep caches isolated between requests', () => {
  const first = createQueryClient();
  const second = createQueryClient();
  try {
    first.setQueryData(['private'], { user: 1 });
    assert.equal(second.getQueryData(['private']), undefined);
  } finally {
    first.clear();
    second.clear();
  }
});
