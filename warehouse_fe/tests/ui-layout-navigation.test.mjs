import assert from 'node:assert/strict';
import test from 'node:test';
import { rig } from './helpers/wms-rig.mjs';
import { useLocationExplorer } from '@/features/locations/hooks/use-location-explorer';
import { outboundWorkflowTab } from '@/features/outbound/utils/outbound-tabs';

const bin = {
  id: 4,
  warehouseId: 1,
  parentId: 3,
  code: 'BIN-A',
  locationType: 'BIN',
  children: [],
};
const rack = {
  id: 3,
  warehouseId: 1,
  parentId: 2,
  code: 'RACK-A',
  locationType: 'RACK',
  children: [bin],
};
const aisle = {
  id: 2,
  warehouseId: 1,
  parentId: 1,
  code: 'AISLE-A',
  locationType: 'AISLE',
  children: [rack],
};
const zone = {
  id: 1,
  warehouseId: 1,
  parentId: null,
  code: 'ZONE-A',
  locationType: 'ZONE',
  children: [aisle],
};
const row = (location) => ({ location, depth: 0, hasChildren: Boolean(location.children?.length) });

test('location selection follows a child beyond the current tree page and preserves its ancestor path', () => {
  const h = rig(() => useLocationExplorer([zone], 1, [row(zone)], ''), false);
  h.render().select(bin.id);
  assert.equal(h.render().selected.id, bin.id);
  assert.deepEqual(
    h.render().ancestors.map((item) => item.code),
    ['ZONE-A', 'AISLE-A', 'RACK-A']
  );
});

test('changing warehouse discards an old location even when two warehouses have the same code', () => {
  let warehouseId = 1;
  let tree = [zone];
  const h = rig(() => useLocationExplorer(tree, warehouseId, tree.map(row), ''), false);
  h.render().select(bin.id);
  warehouseId = 2;
  tree = [{ ...zone, id: 10, warehouseId: 2, children: [] }];
  assert.equal(h.render().selected.id, 10);
  assert.deepEqual(h.render().ancestors, []);
});

test('changing location search selects a matching result and empty results do not retain unrelated detail', () => {
  let criteria = '';
  let rows = [row(zone)];
  const h = rig(() => useLocationExplorer([zone], 1, rows, criteria), false);
  h.render().select(rack.id);
  criteria = 'BIN-A';
  rows = [row(bin)];
  assert.equal(h.render().selected.id, bin.id);
  criteria = 'missing';
  rows = [];
  assert.equal(h.render().selected, null);
});

test('an unloaded location tree and an undefined warehouse safely render without selection', () => {
  const h = rig(() => useLocationExplorer([], undefined, [], ''), false);
  assert.equal(h.render().selected, null);
  h.render().select(123);
  assert.equal(h.render().selected, null);
});

test('outbound opens the actionable section for allocation, picking and staged or partially shipped packages', () => {
  for (const status of ['DRAFT', 'ALLOCATED', 'SHORTAGE'])
    assert.equal(outboundWorkflowTab(status), 'allocation');
  for (const status of ['RESERVED', 'PICKING'])
    assert.equal(outboundWorkflowTab(status), 'picking');
  for (const status of ['STAGED', 'PACKING', 'PACKED', 'PARTIALLY_SHIPPED', 'SHIPPED'])
    assert.equal(outboundWorkflowTab(status), 'packing');
  assert.equal(outboundWorkflowTab('CANCELLED'), 'overview');
});
