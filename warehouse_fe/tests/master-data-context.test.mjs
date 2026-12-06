import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { useAuthStore } from '@/stores/auth.store';
import { WmsSessionProvider, useWmsSession } from '@/features/auth/context/session-context';
import { ROUTES, MASTER_DATA_TAB } from '@/constants';
import { isGlobalMasterDataRequest, getRequestWarehouseId } from '@/lib/api-warehouse';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import { useMasterDataPage } from '@/features/master-data/hooks/use-master-data-page';
import { useMasterDataPermissions } from '@/features/master-data/hooks/use-master-data-permissions';
import { useCatalogManagement } from '@/features/master-data/hooks/use-catalog-management';
import { useLookupTools } from '@/features/master-data/hooks/use-lookup-tools';
import { findMasterDataSkus } from '@/features/master-data/utils/lookup';

import { MasterDataEmptyState } from '@/features/master-data/components/master-data-empty-state';
import { rig } from './helpers/wms-rig.mjs';

// Import Next's presentation components in their server environment, then restore
// the storage-only browser fixture for Zustand snapshots.
const browserFixture = globalThis.window;
delete globalThis.window;
const { MasterDataPage } = await import('@/features/master-data/components/master-data-page');
globalThis.window = browserFixture;

const skus = [
  {
    id: 3,
    skuCode: 'TOMATO',
    name: 'Cà chua',
    categoryId: 1,
    status: 'ACTIVE',
    barcodes: [
      { barcode: '123', isActive: true },
      { barcode: 'inactive', isActive: false },
    ],
  },
];
const uoms = [
  { id: 4, code: 'BOX', name: 'Thùng', isActive: true },
  { id: 5, code: 'KG', name: 'Kilogram', isActive: true },
];
function session(permissions = ['CATEGORY.READ', 'UOM.READ', 'SKU.READ'], key = 'all') {
  useAuthStore.getState().setSession({
    user: {
      id: 'master-user',
      name: 'Operator',
      email: 'operator@example.com',
      assignments: [
        { role: 'VIEWER', warehouseId: '1', warehouse: 'Kho A', permissions },
        { role: 'VIEWER', warehouseId: '2', warehouse: 'Kho B', permissions: ['INVENTORY.READ'] },
      ],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey(key);
}
function html(component) {
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, get) => get());
  try {
    return renderToStaticMarkup(createElement(WmsSessionProvider, null, component));
  } finally {
    snapshot.mock.restore();
  }
}

test('only the audited global endpoints bypass warehouse context', () => {
  for (const path of [
    '/master-data/skus',
    '/api/master-data/skus/3',
    '/master-data/uoms/convert',
    'http://api.test/api/master-data/categories?keyword=x',
    '/master-data/barcodes',
  ]) {
    assert.equal(isGlobalMasterDataRequest(path), true);
    assert.equal(
      getRequestWarehouseId(
        { url: path },
        { workingWarehouseKey: 'warehouse:1', user: { assignments: [{ warehouseId: '1' }] } }
      ),
      null
    );
  }
  for (const path of [
    '/master-data/locations',
    '/master-data/warehouses/1/location-tree',
    '/master-data/lookup/barcode/BIN',
    '/inventory',
    '/outbound/orders',
    '/master-data/skus-other',
  ])
    assert.equal(isGlobalMasterDataRequest(path), false);
});

test('global permissions and route remain available in another warehouse; scoped permissions still follow it', () => {
  session(undefined, 'warehouse:2');
  const h = rig(() => ({ global: useMasterDataPermissions(), scoped: useWmsSession() }));
  const f = h.render();
  assert.equal(f.global.can('SKU.READ'), true);
  assert.equal(f.global.can('SKU.CREATE'), false);
  assert.equal(f.scoped.can('SKU.READ'), false);
  assert.equal(f.scoped.can('INVENTORY.READ'), true);
  assert.equal(f.scoped.canAccess(ROUTES.MASTER_DATA), true);
  session([], 'warehouse:2');
  assert.equal(h.render().scoped.canAccess(ROUTES.MASTER_DATA), false);
});

test('all and single scopes keep global hierarchy and do not add a warehouse selector', () => {
  for (const key of ['all', 'warehouse:1', 'warehouse:2', 'all']) {
    session(undefined, key);
    const markup = html(createElement(MasterDataPage));
    assert.match(markup, /Quản lý thông tin dùng chung của hệ thống/);
    for (const label of ['Phân loại nông sản', 'Đơn vị tính', 'Sản phẩm &amp; mã vạch'])
      assert.ok(markup.includes(label));
    assert.doesNotMatch(markup, /Chọn kho|Vui lòng chọn kho|warehouseId/);
  }
});

test('SKU loading and local search are global; catalog failures are isolated', async () => {
  session();
  const mocks = [
    mock.method(masterDataService, 'getSkus', async (...args) => {
      assert.deepEqual(args, []);
      return skus;
    }),
    mock.method(masterDataService, 'getCategories', async () => {
      throw new Error('Catalog unavailable');
    }),
    mock.method(masterDataService, 'getUoms', async () => uoms),
  ];
  try {
    const h = rig(useMasterDataPage);
    await h.render().load();
    let f = h.render();
    assert.equal(f.error, null);
    assert.match(f.catalogError, /Catalog unavailable/);
    assert.deepEqual(f.visibleSkus, skus);
    f.setQuery(' cà CHUA ');
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
    f = h.render();
    assert.deepEqual(f.visibleSkus, skus);
    f.setCategoryId('2');
    assert.deepEqual(h.render().visibleSkus, []);
    assert.equal(mocks[0].mock.callCount(), 1);
  } finally {
    mocks.forEach((m) => m.mock.restore());
  }
});

for (const kind of [MASTER_DATA_TAB.CATEGORY, MASTER_DATA_TAB.UOM]) {
  test(`${kind} catalog search is independent of the header and denied reads make no request`, async () => {
    session();
    const method = kind === MASTER_DATA_TAB.CATEGORY ? 'getCategories' : 'getUoms';
    const read = mock.method(masterDataService, method, async () => [
      { id: 1, code: 'BOX', name: 'Thùng' },
    ]);
    try {
      const h = rig(() => useCatalogManagement(kind));
      await h.render().load();
      h.render().setQuery(' ThÙng ');
      useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
      assert.equal(h.render().filtered.length, 1);
      h.render().setQuery('missing');
      assert.equal(h.render().filtered.length, 0);
      session([]);
      await rig(() => useCatalogManagement(kind))
        .render()
        .load();
      assert.equal(read.mock.callCount(), 1);
    } finally {
      read.mock.restore();
    }
  });
}

test('global lookup matches barcode before SKU, ignores inactive barcode and returns all matching names', () => {
  assert.deepEqual(findMasterDataSkus(skus, ' 123 '), skus);
  assert.deepEqual(findMasterDataSkus(skus, 'tomato'), skus);
  assert.deepEqual(findMasterDataSkus(skus, 'CÀ CHUA'), skus);
  assert.deepEqual(findMasterDataSkus(skus, 'BIN-1'), []);
  assert.deepEqual(findMasterDataSkus(skus, 'inactive'), []);
  const second = { ...skus[0], id: 8, skuCode: 'TOMATO2' };
  assert.equal(findMasterDataSkus([...skus, second], 'Cà').length, 2);
});

test('read-only conversion uses global catalogs and sends exact string IDs and quantity without barcode-create access', async () => {
  session(['SKU.READ', 'UOM.READ'], 'warehouse:2');
  const readTargets = mock.method(masterDataService, 'getBarcodeTargets', async () => {
    throw new Error('must not be called');
  });
  const write = mock.method(masterDataService, 'convertExact', async (body) => {
    assert.deepEqual(body, { skuId: '3', fromUomId: '4', toUomId: '5', quantity: '1' });
    return { convertedQuantity: 12, toUomCode: 'KG', factor: 12 };
  });
  try {
    const h = rig(() => useLookupTools({ skus, uoms }));
    let f = h.render();
    f.setSkuId('3');
    f.setFromUomId('4');
    f.setToUomId('5');
    f.setQuantity('1');
    f = h.render();
    await Promise.all([f.convert(), f.convert()]);
    assert.equal(write.mock.callCount(), 1);
    assert.equal(h.render().conversion.convertedQuantity, 12);
    assert.equal(readTargets.mock.callCount(), 0);
  } finally {
    write.mock.restore();
    readTargets.mock.restore();
  }
});

test('changing conversion inputs discards an older result and lookup never calls the mixed location scanner', async () => {
  session(['SKU.READ', 'UOM.READ']);
  let resolve;
  const write = mock.method(
    masterDataService,
    'convertExact',
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  const scanner = mock.method(masterDataService, 'lookup', async () => {
    throw new Error('must not be called');
  });
  try {
    const h = rig(() => useLookupTools({ skus, uoms }));
    let f = h.render();
    f.setSkuId('3');
    f.setFromUomId('4');
    f.setQuantity('1');
    f = h.render();
    const pending = f.convert();
    h.render().setQuantity('2');
    resolve({ convertedQuantity: 12 });
    await pending;
    assert.equal(h.render().conversion, undefined);
    h.render().setCode('123');
    h.render().scan();
    assert.deepEqual(h.render().lookup, skus);
    assert.equal(scanner.mock.callCount(), 0);
  } finally {
    write.mock.restore();
    scanner.mock.restore();
  }
});

test('empty data, no search results and denied reads have distinct visible states', () => {
  const empty = renderToStaticMarkup(
    createElement(MasterDataEmptyState, { noun: 'SKU nào', filtered: false, onClear() {} })
  );
  assert.match(empty, /Chưa có SKU nào/);
  assert.doesNotMatch(empty, /Xóa bộ lọc/);
  const filtered = renderToStaticMarkup(
    createElement(MasterDataEmptyState, { noun: 'SKU nào', filtered: true, onClear() {} })
  );
  assert.match(filtered, /Không tìm thấy dữ liệu phù hợp/);
  assert.match(filtered, /Xóa bộ lọc/);
  session(['CATEGORY.CREATE']);
  const denied = html(createElement(MasterDataPage));
  assert.match(denied, /Bạn chưa có quyền xem danh sách phân loại/);
  assert.doesNotMatch(denied, /Chưa có phân loại|Vui lòng chọn kho/);
});

test('all → A → B → all preserves global data and search without repeating GETs', async () => {
  session();
  const readers = [
    mock.method(masterDataService, 'getSkus', async () => skus),
    mock.method(masterDataService, 'getCategories', async () => []),
    mock.method(masterDataService, 'getUoms', async () => uoms),
  ];
  try {
    const h = rig(useMasterDataPage, true, true);
    h.render();
    h.effects().forEach((effect) => effect());
    await new Promise((resolve) => setImmediate(resolve));
    let f = h.render();
    assert.deepEqual(f.skus, skus);
    f.setQuery('tomato');
    for (const key of ['warehouse:1', 'warehouse:2', 'all']) {
      useAuthStore.getState().setWorkingWarehouseKey(key);
      f = h.render();
      // Refresh subscriptions may rebind to the new warehouse; cached global
      // options and the user's search must remain intact without another GET.
      h.effects().forEach((effect) => effect());
      assert.deepEqual(f.visibleSkus, skus);
      assert.equal(f.query, 'tomato');
    }
    readers.forEach((reader) => assert.equal(reader.mock.callCount(), 1));
  } finally {
    readers.forEach((reader) => reader.mock.restore());
  }
});
