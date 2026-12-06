import './storage.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reservePayload } from '@/features/outbound/utils/outbound.utils';
import { adjustmentPayload } from '@/features/stock-adjustments/utils/adjustment-payload';
import {
  formatDecimalText,
  compareDecimalText,
  subtractDecimalText,
  legacyDecimalNumber,
  legacyIdentifierNumber,
} from '@/lib/numeric-contract';
import { binState } from '@/features/locations/utils/location-stock';
import {
  inventorySummaryCriteria,
  parseInventoryFilters,
} from '@/features/inventory/utils/inventory-filters';
import { parseOperationFilters, operationFilterUrl } from '@/lib/operation-filters';
import { outboundDraftSchema } from '@/features/outbound/schemas/outbound.schema';
import {
  countDashboardTasks,
  outboundDashboardTasks,
} from '@/features/dashboard/utils/dashboard-tasks';

test('adjustment preserves large IDs and adjacent 18,4 quantities without Number rounding', () => {
  const inventory = {
    warehouseId: '9007199254740993',
    id: '9007199254740995',
    qtyOnHand: '99999999999999.9999',
    qtyReserved: '99999999999999.9997',
  };
  assert.deepEqual(adjustmentPayload(inventory, '99999999999999.9998', '  kiểm đếm  '), {
    warehouseId: inventory.warehouseId,
    inventoryId: inventory.id,
    countedQuantity: '99999999999999.9998',
    reason: 'kiểm đếm',
  });
  assert.equal(subtractDecimalText('99999999999999.9998', inventory.qtyOnHand), '-0.0001');
  assert.equal(compareDecimalText('99999999999999.9998', inventory.qtyReserved), 1);
  assert.throws(() => adjustmentPayload(inventory, '99999999999999.9996', 'test'));
  assert.throws(() => legacyDecimalNumber('99999999999999.9998'));
  assert.throws(() => legacyIdentifierNumber(inventory.id));
});
test('an unloaded/denied stock summary cannot label a BIN empty; blocked inventory overrides stocked', () => {
  const bin = { id: 1, isActive: true, isPickable: true };
  assert.equal(binState(bin, undefined), 'unknown');
  assert.equal(binState(bin, []), 'empty');
  assert.equal(
    binState(bin, [{ locationId: '1', balances: 0, blockedBalances: 0, frozen: true }]),
    'blocked'
  );
  assert.equal(binState(bin, [{ locationId: '1', balances: 1001, blockedBalances: 0 }]), 'stocked');
  assert.equal(binState(bin, [{ locationId: '1', balances: 1, blockedBalances: 1 }]), 'blocked');
});
test('inventory location links and work-queue filters round-trip without accepting unsafe IDs', () => {
  assert.equal(
    parseInventoryFilters(new URLSearchParams('locationId=9007199254740993')).locationId,
    '9007199254740993'
  );
  assert.equal(parseInventoryFilters(new URLSearchParams('locationId=1e2')).locationId, undefined);
  const filters = parseOperationFilters(new URLSearchParams('onlyMine=true&overdue=true'), []);
  assert.equal(filters.onlyMine, true);
  assert.equal(filters.overdue, true);
  const url = operationFilterUrl(new URLSearchParams('orderId=42&step=picking'), filters);
  assert.match(url, /orderId=42/);
  assert.match(url, /overdue=true/);
});
test('outbound draft sends exact amounts with per-line shelf life and rejects deadline after delivery', () => {
  const future = Date.now() + 86400000;
  const draft = {
    orderNo: 'SO',
    customerName: 'KH',
    customerPhone: '',
    shippingAddress: 'Address',
    deliveryDate: new Date(future + 3600000).toISOString(),
    pickingDueAt: new Date(future).toISOString(),
    minimumShelfLifeDays: '2',
    note: '',
    items: [
      {
        skuId: '1',
        quantity: '99999999999999.9999',
        unitPrice: '0.0001',
        minimumShelfLifeDays: '7',
      },
    ],
  };
  const parsed = outboundDraftSchema.parse(draft);
  assert.equal(parsed.items[0].quantity, '99999999999999.9999');
  assert.equal(parsed.items[0].minimumShelfLifeDays, 7);
  assert.equal(
    outboundDraftSchema.safeParse({
      ...draft,
      pickingDueAt: new Date(future + 7200000).toISOString(),
    }).success,
    false
  );
  assert.equal(
    outboundDraftSchema.safeParse({
      ...draft,
      items: [{ ...draft.items[0], minimumShelfLifeDays: '-1' }],
    }).success,
    false
  );
});
test('dashboard work links open the correct warehouse, order and picking tab', () => {
  const [task] = outboundDashboardTasks([
    {
      id: 42,
      warehouseId: 2,
      orderNo: 'SO-42',
      customerName: 'KH',
      status: 'PICKING',
      pickingDueAt: '2026-10-12T00:00:00Z',
      pickingOverdue: true,
    },
  ]);
  assert.match(task.route, /orderId=42&orderWarehouseId=2&step=picking/);
  assert.match(task.title, /Quá hạn soạn/);
});

test('count queue exposes live counts and approval actions rather than completed documents', () => {
  const [task] = countDashboardTasks([
    {
      id: '9007199254740993',
      warehouseId: '2',
      locationCode: 'BIN-01',
      itemCount: 3,
      createdByName: 'Nhân viên',
      status: 'PENDING_APPROVAL',
    },
  ]);
  assert.equal(task.key, 'count:2:9007199254740993');
  assert.match(task.title, /Duyệt chênh lệch/);
  assert.equal(task.route, '/admin/cycle-counts');
});

test('reservation groups decimal quantities exactly and rejects lossy legacy quantities before submitting', () => {
  const order = {
    warehouseId: 2,
    orderNo: 'SO',
    items: [
      {
        allocations: [
          { inventoryId: 1, quantity: '0.1', status: 'PLANNED' },
          { inventoryId: 1, quantity: '0.2', status: 'PLANNED' },
        ],
      },
    ],
  };
  assert.equal(reservePayload(order).allocations[0].quantity, 0.3);
  order.items[0].allocations[0].quantity = '99999999999999.9999';
  order.items[0].allocations.pop();
  assert.throws(() => reservePayload(order));
});

test('location deep links restore an authorized warehouse, then a manual scope switch clears the old location URL', async () => {
  const { useAuthStore } = await import('@/stores/auth.store');
  const { rig } = await import('./helpers/wms-rig.mjs');
  const { LocationsPage } = await import('@/features/locations/components/locations-page');
  useAuthStore.getState().setSession({
    user: {
      id: 'operator',
      name: 'Operator',
      email: 'test@local.test',
      assignments: [{ role: 'ADMIN', warehouseId: null, warehouse: null, permissions: [] }],
      permissions: [],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setAvailableWarehouses([
    { id: '2', name: 'HCM' },
    { id: '3', name: 'DN' },
  ]);
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  const calls = [],
    navigation = { search: 'wh=3&loc=25', router: { replace: (url) => calls.push(url) } };
  const h = rig(LocationsPage, true, true, false, navigation);
  h.render();
  h.effects().forEach((effect) => effect());
  assert.equal(useAuthStore.getState().workingWarehouseKey, 'warehouse:3');
  h.render();
  h.effects().forEach((effect) => effect());
  assert.equal(calls.length, 0);
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  h.render();
  h.effects().forEach((effect) => effect());
  assert.equal(calls.at(-1), '/admin/locations?wh=2');
});

test('inventory suppresses a previous warehouse location during the URL update, including intermediate renders', async () => {
  const { rig } = await import('./helpers/wms-rig.mjs');
  const { useInventoryFilters } = await import('@/features/inventory/hooks/use-inventory-filters');
  let scope = 'warehouse:2';
  const calls = [],
    navigation = {
      search: 'locationId=13&page=4',
      path: '/admin/inventory',
      router: { replace: (url) => calls.push(url) },
    };
  const h = rig(() => useInventoryFilters(scope), false, true, false, navigation);
  assert.equal(h.render().filters.locationId, '13');
  scope = 'warehouse:3';
  assert.equal(h.render().filters.locationId, undefined);
  h.effects().forEach((effect) => effect());
  assert.equal(h.render().filters.locationId, undefined);
  assert.equal(calls.at(-1), '/admin/inventory');
  navigation.search = '';
  assert.equal(h.render().filters.locationId, undefined);
});

test('inventory KPI requests/cache criteria retain BIN and SKU filters while ignoring pagination and sort', () => {
  const filters = parseInventoryFilters(
    new URLSearchParams('locationId=13&skuId=42&expiry=near&page=4&pageSize=20&sort=sku')
  );
  const criteria = inventorySummaryCriteria(filters);
  assert.equal(criteria.locationId, '13');
  assert.equal(criteria.skuId, '42');
  assert.equal(criteria.expiry, 'near');
  assert.equal('page' in criteria, false);
  assert.equal('pageSize' in criteria, false);
  assert.equal('sort' in criteria, false);
  assert.deepEqual(inventorySummaryCriteria({ ...filters, page: 5, sort: 'updated' }), criteria);
  assert.notDeepEqual(inventorySummaryCriteria({ ...filters, locationId: '26' }), criteria);
});

test('inventory displays all 18,4 digits with locale separators rather than rounding its exact balance', () => {
  assert.equal(formatDecimalText('99999999999999.9999'), '99.999.999.999.999,9999');
  assert.equal(formatDecimalText('99999999999999.9999', 'en-US'), '99,999,999,999,999.9999');
  assert.equal(formatDecimalText('-0.0001'), '-0,0001');
});
