import assert from 'node:assert/strict';
import test from 'node:test';
import { getExpiryWarning } from '@/features/inbound/utils/expiry-warning';
import {
  receiptConfirmationPayload,
  receiptStatusLabel,
} from '@/features/inbound/utils/receipt-actions';

test('expiry warning uses local calendar days and includes the 30-day boundary', () => {
  const original = process.env.TZ;
  try {
    for (const timezone of ['Asia/Ho_Chi_Minh', 'America/Los_Angeles', 'UTC']) {
      process.env.TZ = timezone;
      const now = new Date(2026, 9, 6, 23, 59);
      assert.equal(getExpiryWarning('2026-10-05', now)?.type, 'expired');
      assert.equal(getExpiryWarning('2026-10-06', now)?.type, 'near');
      assert.match(getExpiryWarning('2026-10-06', now).text, /0 ngày/);
      assert.match(getExpiryWarning('2026-11-05', now).text, /30 ngày/);
      assert.equal(getExpiryWarning('2026-11-06', now), null);
      assert.equal(getExpiryWarning('2026-02-30', now), null);
      assert.equal(getExpiryWarning('', now), null);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('confirmation uses saved line IDs, warehouse, quantities and native dates', () => {
  const receipt = {
    id: 8,
    warehouse: { id: 2 },
    items: [
      {
        id: 13,
        skuId: 4,
        uomId: 5,
        expectedQuantity: 0.0001,
        lotNo: 'LOT-1',
        manufacturedAt: '2026-10-06T00:00:00.000Z',
        expiryDate: '2026-10-20T00:00:00.000Z',
      },
      {
        id: 14,
        skuId: 6,
        uomId: 7,
        expectedQuantity: 2,
        lotNo: null,
        manufacturedAt: null,
        expiryDate: null,
      },
    ],
  };
  assert.deepEqual(receiptConfirmationPayload(receipt), {
    receiptId: 8,
    warehouseId: 2,
    receivedItems: [
      {
        lineId: 13,
        skuId: 4,
        uomId: 5,
        receivedQuantity: 0.0001,
        lotNo: 'LOT-1',
        manufacturedAt: '2026-10-06',
        expiryDate: '2026-10-20',
      },
      { lineId: 14, skuId: 6, uomId: 7, receivedQuantity: 2 },
    ],
  });
  assert.equal(receiptStatusLabel('CANCELLED'), 'Đã huỷ');
});
