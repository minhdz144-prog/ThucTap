import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizePaginationParams } from '@/lib/api-pagination';
import { DEFAULT_PAGINATION, PAGE_SIZE_OPTIONS } from '@/constants/app';

test('pagination normalizes sizes to positive integers up to 20', () => {
  for (const [input, expected] of [
    [100, 20],
    ['50', 20],
    [20, 20],
    [10, 10],
    [1, 1],
    [2.9, 2],
    [0, 1],
    [-5, 1],
    [NaN, 10],
    [Infinity, 10],
    ['invalid', 10],
  ]) {
    assert.deepEqual(normalizePaginationParams({ pageSize: input, limit: input, page: 2 }), {
      pageSize: expected,
      limit: expected,
      page: 2,
    });
  }
  assert.equal(normalizePaginationParams(undefined), undefined);
  assert.deepEqual(normalizePaginationParams({ warehouseId: 2 }), { warehouseId: 2 });
  assert.ok(PAGE_SIZE_OPTIONS.every((size) => size <= DEFAULT_PAGINATION.MAX_PAGE_SIZE));
  assert.ok(PAGE_SIZE_OPTIONS.includes(20));
});
