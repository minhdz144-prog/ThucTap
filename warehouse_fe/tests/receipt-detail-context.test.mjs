import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { PERMISSION } from '@/constants';
import { useAuthStore } from '@/stores/auth.store';
import { inboundService } from '@/features/inbound/services/inbound.service';
import { useReceiptDetail } from '@/features/inbound/hooks/use-receipt-detail';
import { rig } from './helpers/wms-rig.mjs';

function session(key = 'warehouse:1', permissions = [PERMISSION.INBOUND.CREATE]) {
  useAuthStore.getState().setSession({
    user: {
      id: 'reader',
      name: 'Reader',
      email: 'reader@example.com',
      assignments: [{ role: 'ADMIN', warehouseId: null, warehouse: null, permissions }],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setAvailableWarehouses([
    { id: '1', name: 'Kho 1' },
    { id: '2', name: 'Kho 2' },
  ]);
  useAuthStore.getState().setWorkingWarehouseKey(key);
}
async function effects(state) {
  state.effects().forEach((effect) => effect());
  await new Promise((resolve) => setImmediate(resolve));
}

test('receipt detail follows the header warehouse over its URL and ignores late results after switching', async () => {
  session();
  const requests = [];
  const request = mock.method(
    inboundService,
    'getReceipt',
    (id, warehouseId) =>
      new Promise((resolve) => {
        requests.push({ id, warehouseId, resolve });
      })
  );
  try {
    const state = rig(() => useReceiptDetail({ receiptId: 6, initialWarehouseId: 2 }), true, true);
    assert.equal(state.render().warehouseId, '1');
    await effects(state);
    assert.equal(requests[0].warehouseId, 1);
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
    assert.equal(state.render().receipt, null);
    await effects(state);
    assert.equal(requests[1].warehouseId, 2);
    requests[1].resolve({ id: 6, warehouse: { id: 2 } });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(state.render().receipt.warehouse.id, 2);
    requests[0].resolve({ id: 6, warehouse: { id: 1 } });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(state.render().receipt.warehouse.id, 2);
  } finally {
    request.mock.restore();
  }
});

test('all-warehouse mode preserves the linked receipt scope and reload without fetching warehouse options', async () => {
  session('all');
  const request = mock.method(inboundService, 'getReceipt', async (id, warehouseId) => ({
    id,
    warehouse: { id: warehouseId },
  }));
  const options = mock.method(inboundService, 'getWarehouseOptions', async () => []);
  try {
    const state = rig(() => useReceiptDetail({ receiptId: 6, initialWarehouseId: 2 }), true, true);
    state.render();
    await effects(state);
    assert.equal(state.render().receipt.warehouse.id, 2);
    await state.render().reload();
    assert.equal(request.mock.callCount(), 2);
    assert.equal(options.mock.callCount(), 0);
    assert.deepEqual(request.mock.calls[0].arguments, [6, 2]);
  } finally {
    request.mock.restore();
    options.mock.restore();
  }
});

test('missing or inaccessible linked warehouse and missing permission do not request receipt data', async () => {
  const request = mock.method(inboundService, 'getReceipt', async () => ({ id: 6 }));
  try {
    for (const initialWarehouseId of [NaN, 0, 3]) {
      session('all');
      const state = rig(() => useReceiptDetail({ receiptId: 6, initialWarehouseId }), true, true);
      assert.equal(state.render().warehouseId, '');
      await effects(state);
      assert.equal(state.render().receipt, null);
    }
    session('warehouse:1', []);
    const state = rig(() => useReceiptDetail({ receiptId: 6, initialWarehouseId: 1 }), true, true);
    assert.equal(state.render().allowed, false);
    await effects(state);
    assert.equal(request.mock.callCount(), 0);
  } finally {
    request.mock.restore();
  }
});
