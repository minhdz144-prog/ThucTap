import './storage.mjs';
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { useAuthStore } from '@/stores/auth.store';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
import { useStockMovement } from '@/features/warehouse-workflows/hooks/use-stock-movement';
import {
  stockMovementSchema,
  putawaySuggestionSchema,
} from '@/features/warehouse-workflows/schemas/stock-movement';
import { warehouseWorkflowService } from '@/features/warehouse-workflows/services/warehouse-workflow.service';
import { ROUTES } from '@/constants/app';
import { canAccessRoute } from '@/features/auth/utils/permissions';

const form = {
  warehouseId: '2',
  skuId: '3',
  fromLocationId: '4',
  toLocationId: '5',
  quantity: '0.0001',
  lotId: '7',
  lotNo: ' LOT-1 ',
  reference: ' TR-1 ',
  note: ' Test ',
};
const locations = [4, 5].map((id) => ({ id, warehouseId: 2, isActive: true, locationType: 'BIN' }));

function movement({
  kind = 'transfer',
  permissions = ['TRANSFER.CREATE'],
  fields = {},
  warehouse = '2',
  bins = locations,
  skus = [{ id: 3, isLotTracked: true }],
  onClose = () => {},
} = {}) {
  useAuthStore.getState().setSession({
    user: {
      id: 'operator',
      name: 'Operator',
      email: 'operator@example.com',
      permissions: [],
      assignments: [
        { role: 'WH_MANAGER', warehouseId: '2', warehouse: 'Kho 2', permissions },
        { role: 'WH_MANAGER', warehouseId: '3', warehouse: 'Kho 3', permissions },
      ],
    },
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
  });
  useAuthStore.getState().setWorkingWarehouseKey(`warehouse:${warehouse}`);
  const initialStates = [
    { ...form, ...fields },
    false,
    null,
    false,
    null,
    skus,
    { warehouseId: '2', items: bins },
  ];
  const updates = [];
  let index = 0,
    result;
  function Probe() {
    result = useStockMovement(kind, onClose);
    return null;
  }
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, getSnapshot) =>
    getSnapshot()
  );
  const state = mock.method(reactHooks, 'useState', () => {
    const slot = index++;
    return [initialStates[slot], (value) => updates.push({ slot, value })];
  });
  try {
    renderToStaticMarkup(createElement(WmsSessionProvider, null, createElement(Probe)));
  } finally {
    snapshot.mock.restore();
    state.mock.restore();
  }
  return { result, updates };
}

test('movement schema checks IDs, minimum quantity and distinct bins; suggestions need no destination', () => {
  assert.equal(stockMovementSchema.safeParse(form).success, true);
  for (const patch of [
    { warehouseId: '' },
    { skuId: '1.5' },
    { quantity: '0' },
    { quantity: '0.00001' },
    { quantity: 'Infinity' },
    { toLocationId: '4' },
  ]) {
    assert.equal(stockMovementSchema.safeParse({ ...form, ...patch }).success, false);
  }
  assert.equal(
    putawaySuggestionSchema.safeParse({ warehouseId: '2', skuId: '3', quantity: '1' }).success,
    true
  );
});

test('merge preserves access to putaway, transfer, opening stock and receipt routes', () => {
  for (const [route, permission] of [
    [ROUTES.PUTAWAY, 'PUTAWAY.CONFIRM'],
    [ROUTES.TRANSFER, 'TRANSFER.CREATE'],
    [ROUTES.OPENING_STOCK, 'STOCK.OPENING'],
  ]) {
    assert.equal(canAccessRoute(new Set([permission]), route), true);
    assert.equal(canAccessRoute(new Set(), route), false);
  }
  assert.equal(ROUTES.INBOUND_RECEIPT(1, 2), '/admin/inbound/receipts/1?warehouseId=2');
});

test('movement handlers block missing permission, lot, stale warehouse and foreign/inactive bins', async () => {
  const request = mock.method(warehouseWorkflowService, 'createTransfer', async () => {});
  try {
    for (const options of [
      { permissions: [] },
      { fields: { lotNo: ' ' } },
      { warehouse: '3' },
      { bins: [{ ...locations[0], warehouseId: 3 }, locations[1]] },
      { bins: [{ ...locations[0], isActive: false }, locations[1]] },
    ]) {
      const { result } = movement(options);
      assert.equal(result.valid, false);
      await result.submit();
    }
    const { result } = movement();
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    await result.submit();
    assert.equal(request.mock.callCount(), 0);
  } finally {
    request.mock.restore();
  }
});

test('submit trims request fields, prevents duplicates and keeps dialog open while sending', async () => {
  let finish,
    closes = 0;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const request = mock.method(warehouseWorkflowService, 'createTransfer', async () => pending);
  try {
    const { result, updates } = movement({
      onClose: () => {
        closes++;
      },
    });
    assert.equal(result.valid, true);
    const first = result.submit();
    await result.submit();
    result.close();
    assert.equal(closes, 0);
    finish();
    await first;
    assert.deepEqual(request.mock.calls[0].arguments[0], {
      warehouseId: 2,
      skuId: 3,
      fromLocationId: 4,
      toLocationId: 5,
      quantity: 0.0001,
      lotId: 7,
      lotNo: 'LOT-1',
      transferNo: 'TR-1',
      note: 'Test',
    });
    assert.equal(request.mock.callCount(), 1);
    assert.ok(updates.some(({ slot, value }) => slot === 3 && value === true));
    result.close();
    assert.equal(closes, 1);
  } finally {
    request.mock.restore();
  }
});

test('suggestions work before source/destination selection and choose a real BIN with enough capacity', async () => {
  const request = mock.method(warehouseWorkflowService, 'suggestPutaway', async () => ({
    recommendedLocations: [
      { locationId: 99, availableCapacity: 10, code: 'foreign' },
      { locationId: 4, availableCapacity: 0, code: 'full' },
      { locationId: 5, availableCapacity: 1, fullPath: 'BIN-5' },
    ],
  }));
  try {
    const { result, updates } = movement({
      kind: 'putaway',
      permissions: ['PUTAWAY.CONFIRM'],
      fields: { fromLocationId: '', toLocationId: '' },
    });
    assert.equal(result.valid, false);
    assert.equal(result.canSuggest, true);
    await result.suggest();
    assert.deepEqual(request.mock.calls[0].arguments[0], {
      warehouseId: 2,
      skuId: 3,
      quantity: 0.0001,
    });
    assert.ok(updates.some(({ slot, value }) => slot === 0 && value.toLocationId === '5'));
    assert.ok(updates.some(({ slot, value }) => slot === 4 && value.includes('BIN-5')));
  } finally {
    request.mock.restore();
  }
});

test('empty SKU results end loading and a failed movement reports error without success', async () => {
  assert.equal(movement({ skus: [] }).result.loadingOptions, false);
  const request = mock.method(warehouseWorkflowService, 'createTransfer', async () => {
    throw new Error('Không đủ tồn khả dụng');
  });
  try {
    const { result, updates } = movement();
    await result.submit();
    assert.ok(updates.some(({ slot, value }) => slot === 2 && value === 'Không đủ tồn khả dụng'));
    assert.equal(
      updates.some(({ slot, value }) => slot === 3 && value === true),
      false
    );
  } finally {
    request.mock.restore();
  }
});
