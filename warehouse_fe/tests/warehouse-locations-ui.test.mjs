import './storage.mjs';
import '@/lib/i18n';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PERMISSION_CODES, WAREHOUSE_SCOPE, WAREHOUSE_EDITOR_KIND, PERMISSION } from '@/constants';
import { useAuthStore } from '@/stores/auth.store';
import { useWarehouseLocationPage } from '@/features/locations/hooks/use-warehouse-location-page';
import { warehouseLocationService as service } from '@/features/locations/services/warehouse-location.service';
import { WarehouseTable } from '@/features/locations/components/warehouse-table';
import { WarehouseDetailsContent } from '@/features/locations/components/warehouse-details-dialog';
import { reactHooks } from './helpers/react-runtime.mjs';
import { withNavigation } from './helpers/navigation-provider.mjs';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { getQueryClient } from '@/lib/query-client';
import { rig } from './helpers/wms-rig.mjs';

const warehouses = [1, 2].map((id) => ({
  id,
  code: `WH${id}`,
  name: `Kho ${id}`,
  address: `Địa chỉ ${id}`,
  status: 'ACTIVE',
}));
const zone = {
  id: 11,
  warehouseId: 2,
  code: 'ZONE-A',
  fullPath: 'WH2/ZONE-A',
  locationType: 'ZONE',
  purpose: 'STORAGE',
  maxWeight: 100,
  maxVolume: 20,
  isPickable: true,
  isActive: true,
  children: [],
};
function session(key = WAREHOUSE_SCOPE.ALL, global = true, permissions = PERMISSION_CODES) {
  useAuthStore.getState().setSession({
    user: {
      id: 'operator',
      name: 'Operator',
      email: 'operator@example.com',
      permissions: [],
      assignments: [
        {
          role: 'ADMIN',
          warehouseId: global ? null : '2',
          warehouse: global ? null : 'Kho 2',
          permissions,
        },
      ],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore
    .getState()
    .setAvailableWarehouses(warehouses.map((item) => ({ id: String(item.id), name: item.name })));
  useAuthStore.getState().setWorkingWarehouseKey(key);
}
async function setup(key, global = true, permissions = PERMISSION_CODES) {
  session(key, global, permissions);
  const mocks = [
    mock.method(service, 'getWarehouses', async () => warehouses),
    mock.method(service, 'getWarehouse', async (id) => warehouses.find((item) => item.id === id)),
    mock.method(service, 'getTree', async () => [zone]),
  ];
  const h = rig(useWarehouseLocationPage, true, true);
  await h.render().loadWarehouses();
  return { h, mocks, restore: () => mocks.forEach((item) => item.mock.restore()) };
}
const render = (component, state) => {
  const store = mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, snapshot) =>
    snapshot()
  );
  try {
    return renderToStaticMarkup(
      withNavigation(
        createElement(
          QueryClientProvider,
          { client: getQueryClient() },
          createElement(WmsSessionProvider, null, createElement(component, { state }))
        )
      )
    );
  } finally {
    store.mock.restore();
  }
};

test('all-warehouse mode shows a paginated warehouse list without auto-selecting or loading a location tree', async () => {
  const f = await setup(WAREHOUSE_SCOPE.ALL);
  try {
    const state = f.h.render();
    assert.equal(state.showWarehouseList, true);
    assert.equal(state.selectedId, null);
    assert.equal(f.mocks[2].mock.callCount(), 0);
    const html = render(WarehouseTable, state);
    for (const item of warehouses)
      for (const label of ['Xem', 'Sửa', 'Xóa'])
        assert.match(html, new RegExp(`aria-label="${label} kho ${item.name}"`));
    assert.doesNotMatch(html, /Kho đang xem|Cây vị trí/);
  } finally {
    f.restore();
  }
});

test('single-warehouse mode follows the header selection and limits accounts assigned to one warehouse', async () => {
  for (const global of [true, false]) {
    const f = await setup('warehouse:2', global);
    try {
      const state = f.h.render();
      assert.equal(state.showWarehouseList, false);
      assert.equal(state.selectedId, 2);
      assert.equal(state.selectedWarehouse.name, 'Kho 2');
      if (!global)
        assert.deepEqual(
          state.warehouses.map((item) => item.id),
          [2]
        );
    } finally {
      f.restore();
    }
  }
});

test('view includes warehouse information and positions, excludes mutation controls, and blocks writes', async () => {
  const f = await setup(WAREHOUSE_SCOPE.ALL);
  const write = mock.method(service, 'updateWarehouse', async () => warehouses[1]);
  try {
    await f.h.render().openDetails(warehouses[1], 'view');
    await f.h.render().refresh();
    const state = f.h.render();
    assert.deepEqual(f.mocks[2].mock.calls[0].arguments, [2]);
    const html = render(WarehouseDetailsContent, state);
    assert.match(html, /Địa chỉ 2/);
    assert.match(html, /ZONE-A/);
    assert.doesNotMatch(
      html,
      /Thêm khu|aria-label="Sửa|aria-label="Vô hiệu|<input[^>]+name="name"/
    );
    await state.openLocation();
    await f.h.render().save();
    assert.equal(f.h.render().editor, null);
    assert.equal(write.mock.callCount(), 0);
  } finally {
    write.mock.restore();
    f.restore();
  }
});

test('edit saves warehouse information and creates a zone in the opened warehouse while retaining details', async () => {
  const f = await setup(WAREHOUSE_SCOPE.ALL);
  const update = mock.method(service, 'updateWarehouse', async (id, payload) => ({
    ...warehouses[1],
    ...payload,
  }));
  const create = mock.method(service, 'createLocation', async () => zone);
  try {
    await f.h.render().openDetails(warehouses[1], 'edit');
    let state = f.h.render();
    state.setWarehouseForm({ ...state.warehouseForm, name: ' Kho mới ' });
    await f.h.render().save();
    assert.deepEqual(update.mock.calls[0].arguments, [
      2,
      { name: 'Kho mới', address: 'Địa chỉ 2' },
    ]);
    assert.equal(f.h.render().details.mode, 'edit');
    await f.h.render().openLocation();
    state = f.h.render();
    state.setLocationForm({ ...state.locationForm, code: 'ZONE-NEW' });
    await f.h.render().save();
    assert.equal(create.mock.calls[0].arguments[0].warehouseId, 2);
    assert.equal(create.mock.calls[0].arguments[0].locationType, 'ZONE');
    assert.equal(f.h.render().editor, null);
    assert.equal(f.h.render().details.item.id, 2);
  } finally {
    update.mock.restore();
    create.mock.restore();
    f.restore();
  }
});

test('permission restrictions hide edit/delete and reject opening edit or a foreign warehouse', async () => {
  const f = await setup(WAREHOUSE_SCOPE.ALL, true, [
    PERMISSION.WAREHOUSE.READ,
    PERMISSION.LOCATION.READ,
  ]);
  try {
    const state = f.h.render();
    const html = render(WarehouseTable, state);
    assert.match(html, /aria-label="Xem kho/);
    assert.doesNotMatch(html, /aria-label="Sửa kho|aria-label="Xóa kho/);
    await state.openDetails(warehouses[1], 'edit');
    await state.openDetails({ ...warehouses[1], id: 999 }, 'view');
    assert.equal(f.h.render().details, null);
    assert.equal(f.mocks[1].mock.callCount(), 0);
  } finally {
    f.restore();
  }
});

test('late tree responses cannot appear in another warehouse or after closing details', async () => {
  const f = await setup(WAREHOUSE_SCOPE.ALL);
  let resolve;
  const pending = mock.method(
    service,
    'getTree',
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  try {
    await f.h.render().openDetails(warehouses[1], 'view');
    const request = f.h.render().refresh();
    f.h.render().closeDetails();
    await f.h.render().openDetails(warehouses[0], 'view');
    resolve([zone]);
    await request;
    assert.equal(f.h.render().selectedId, 1);
    assert.deepEqual(f.h.render().tree, []);
    f.h.render().closeDetails();
    assert.equal(f.h.render().selectedId, null);
  } finally {
    pending.mock.restore();
    f.restore();
  }
});

test('stale detail handlers cannot update or delete after the header scope changes', async () => {
  const f = await setup(WAREHOUSE_SCOPE.ALL);
  const update = mock.method(service, 'updateWarehouse', async () => warehouses[1]);
  const remove = mock.method(service, 'deactivateWarehouse', async () => warehouses[1]);
  try {
    await f.h.render().openDetails(warehouses[1], 'edit');
    let state = f.h.render();
    state.setDeletion({ kind: WAREHOUSE_EDITOR_KIND.WAREHOUSE, item: warehouses[1] });
    state = f.h.render();
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:1');
    await state.save();
    await state.deactivate();
    assert.equal(update.mock.callCount(), 0);
    assert.equal(remove.mock.callCount(), 0);
  } finally {
    update.mock.restore();
    remove.mock.restore();
    f.restore();
  }
});

test('accounts with only location-read permission can still view accessible warehouses and trees', async () => {
  session(WAREHOUSE_SCOPE.ALL, true, [PERMISSION.LOCATION.READ]);
  const locations = mock.method(service, 'getLocations', async () => [
    { ...zone, warehouse: warehouses[1] },
  ]);
  const detail = mock.method(service, 'getWarehouse', async () => {
    throw new Error('Warehouse READ required');
  });
  const tree = mock.method(service, 'getTree', async () => [zone]);
  const h = rig(useWarehouseLocationPage, true, true);
  try {
    await h.render().loadWarehouses();
    assert.match(render(WarehouseTable, h.render()), /aria-label="Xem kho Kho 2"/);
    await h.render().openDetails(warehouses[1], 'view');
    await h.render().refresh();
    assert.equal(h.render().selectedId, 2);
    assert.equal(h.render().tree[0].id, zone.id);
    assert.equal(detail.mock.callCount(), 0);
  } finally {
    locations.mock.restore();
    detail.mock.restore();
    tree.mock.restore();
  }
});
