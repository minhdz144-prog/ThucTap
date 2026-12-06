import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseInventoryFilters,
  inventoryFilterUrl,
} from '@/features/inventory/utils/inventory-filters';
import { getInventoryExpiryStatus } from '@/features/inventory/utils/inventory-expiry';
import { EXPIRY_STATUS } from '@/constants';

test('inventory URL preserves a shareable filter across reload and canonicalizes invalid query values', () => {
  const params = new URLSearchParams(
    'search=Cà+rốt&expiry=near&stock=low&category=Rau&page=4&pageSize=20&sort=expiry&other=keep'
  );
  const filters = parseInventoryFilters(params);
  assert.deepEqual(
    parseInventoryFilters(new URLSearchParams(inventoryFilterUrl(params, filters))),
    filters
  );
  assert.equal(filters.page, 4);
  assert.equal(filters.search, 'Cà rốt');
  assert.equal(
    new URLSearchParams(inventoryFilterUrl(params, { ...filters, page: 1 })).get('page'),
    null
  );
  const invalid = parseInventoryFilters(
    new URLSearchParams('page=-1&pageSize=1000&expiry=wrong&stock=wrong&sort=wrong')
  );
  assert.equal(invalid.page, 1);
  assert.equal(invalid.pageSize, 20);
  assert.equal(invalid.expiry, undefined);
  assert.equal(invalid.stock, undefined);
  assert.equal(invalid.sort, 'updated');
  assert.equal(new URLSearchParams(inventoryFilterUrl(params, filters)).get('other'), 'keep');
});

test('inventory expiry uses the Vietnam calendar at midnight and includes day seven', () => {
  const now = new Date('2026-10-09T18:00:00Z');
  assert.equal(getInventoryExpiryStatus('2026-10-09', now), EXPIRY_STATUS.EXPIRED);
  assert.equal(getInventoryExpiryStatus('2026-10-10', now), EXPIRY_STATUS.NEAR);
  assert.equal(getInventoryExpiryStatus('2026-10-17', now), EXPIRY_STATUS.NEAR);
  assert.equal(getInventoryExpiryStatus('2026-10-18', now), EXPIRY_STATUS.VALID);
  assert.equal(getInventoryExpiryStatus(null, now), EXPIRY_STATUS.UNTRACKED);
});
