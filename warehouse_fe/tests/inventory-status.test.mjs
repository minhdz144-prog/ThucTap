import assert from 'node:assert/strict';
import test from 'node:test';
import { INVENTORY_STATUS } from '@/constants';
import { getInventoryStockStatus } from '@/features/inventory/utils/inventory-status';

test('empty inventory is out of stock for numeric and decimal API quantities', () => {
  for (const qtyOnHand of [0, '0', '0.0000']) {
    assert.equal(
      getInventoryStockStatus({ qtyOnHand, qtyAvailable: '0' }),
      INVENTORY_STATUS.OUT_OF_STOCK
    );
  }
});

test('fully reserved stock is distinct from empty stock and positive fractions remain normal', () => {
  assert.equal(
    getInventoryStockStatus({ qtyOnHand: '20', qtyAvailable: '0' }),
    INVENTORY_STATUS.LOW
  );
  for (const quantity of [16, '28', '0.0001']) {
    assert.equal(
      getInventoryStockStatus({ qtyOnHand: quantity, qtyAvailable: quantity }),
      INVENTORY_STATUS.NORMAL
    );
  }
});

test('invalid total quantities are not classified as empty stock', () => {
  for (const qtyOnHand of ['invalid', 'NaN', 'Infinity']) {
    assert.equal(getInventoryStockStatus({ qtyOnHand, qtyAvailable: 0 }), INVENTORY_STATUS.LOW);
  }
});
