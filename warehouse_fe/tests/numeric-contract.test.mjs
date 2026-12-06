import assert from 'node:assert/strict';
import test from 'node:test';
import { identifierText, decimalText, positiveQuantityText } from '@/lib/numeric-contract';
import { inventoryBalanceContract } from '@/features/inventory/utils/inventory-contract';
test('exact boundary preserves large identifiers and decimal strings while rejecting unsafe legacy IDs', () => {
  assert.equal(identifierText('9007199254740993'), '9007199254740993');
  assert.equal(identifierText(42), '42');
  for (const id of [9007199254740992, '9223372036854775808', '01', '1e3'])
    assert.throws(() => identifierText(id));
  assert.equal(decimalText('99999999999999.9999'), '99999999999999.9999');
  assert.equal(decimalText('000.1000'), '0.1');
  for (const value of ['0.00001', '100000000000000', '1e3', NaN])
    assert.throws(() => decimalText(value));
  assert.throws(() => positiveQuantityText('0.0000'));
  const row = {
    id: '9007199254740993',
    warehouseId: 2,
    skuId: 3,
    locationId: 4,
    lotId: null,
    qtyOnHand: '99999999999999.9999',
    qtyReserved: 0,
    qtyAvailable: '99999999999999.9999',
    lot: null,
  };
  assert.equal(inventoryBalanceContract(row).qtyOnHand, '99999999999999.9999');
  assert.equal(inventoryBalanceContract(row).warehouseId, '2');
  assert.throws(() => inventoryBalanceContract({ ...row, id: 9007199254740992 }));
});
