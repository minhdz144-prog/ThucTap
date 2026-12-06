import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOperationFilters, operationFilterUrl } from '@/lib/operation-filters';
const statuses = ['DRAFT', 'PACKED', 'PARTIALLY_SHIPPED'];
test('receipt/order links retain filters, enforce bounded pagination and preserve unrelated URL parameters', () => {
  const source = new URLSearchParams('search=Rau&page=4&pageSize=5&status=PACKED&tab=orders');
  const filters = parseOperationFilters(source, statuses);
  assert.deepEqual(
    parseOperationFilters(new URLSearchParams(operationFilterUrl(source, filters)), statuses),
    filters
  );
  assert.equal(
    new URLSearchParams(operationFilterUrl(source, { ...filters, page: 1 })).get('page'),
    null
  );
  assert.equal(new URLSearchParams(operationFilterUrl(source, filters)).get('tab'), 'orders');
  const invalid = parseOperationFilters(
    new URLSearchParams('page=9007199254740993&pageSize=1000&status=SHIPPED'),
    statuses
  );
  assert.equal(invalid.page, 1);
  assert.equal(invalid.pageSize, 10);
  assert.equal(invalid.status, undefined);
  assert.equal(
    parseOperationFilters(new URLSearchParams('status=PARTIALLY_SHIPPED'), statuses).status,
    'PARTIALLY_SHIPPED'
  );
});
