import './storage.mjs';
import '@/lib/i18n';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { rig } from './helpers/wms-rig.mjs';
import { useAuthStore } from '@/stores/auth.store';
import { PERMISSION_CODES } from '@/constants';
import {
  useOutboundAction as legacyAction,
  isOutboundContextCurrent as legacyContext,
} from '@/features/outbound/hooks/use-outbound-action';
import { useOutboundAction, isOutboundContextCurrent } from '@/hooks/use-warehouse-action';
import { useCountStart } from '@/features/cycle-counts/hooks/use-count-start';
import { useOutboundStockDetails } from '@/features/outbound/hooks/use-outbound-stock-details';
import { useInventoryRelocation } from '@/features/inventory/hooks/use-inventory-relocation';
import { cycleCountService } from '@/features/cycle-counts/services/cycle-count.service';
import { warehouseLocationService } from '@/features/locations/services/warehouse-location.service';
import { outboundService } from '@/features/outbound/services/outbound.service';
import { readCsvExport } from '@/lib/csv-export.service';
import { apiClient } from '@/lib/api-client';

function session() {
  useAuthStore
    .getState()
    .setSession({
      user: {
        id: '44',
        name: 'Operator',
        email: 'test@example.com',
        permissions: [],
        assignments: [
          { role: 'ADMIN', warehouseId: null, warehouse: null, permissions: PERMISSION_CODES },
        ],
      },
      accessToken: 'test',
      refreshToken: 'test',
    });
  useAuthStore.getState().setAvailableWarehouses([
    { id: '2', name: 'Kho 2' },
    { id: '3', name: 'Kho 3' },
  ]);
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('shared warehouse action preserves the original feature exports by identity', () => {
  assert.equal(legacyAction, useOutboundAction);
  assert.equal(legacyContext, isOutboundContextCurrent);
});

test('count start keeps explicit confirmation and locks a request with unknown outcome', async () => {
  session();
  let closed = 0,
    refreshed = 0;
  const locationMock = mock.method(warehouseLocationService, 'getLocations', async () => [
    { id: 7, warehouseId: 2, locationType: 'BIN', isActive: true },
  ]);
  const startMock = mock.method(cycleCountService, 'start', async () => {
    throw new Error('Offline');
  });
  try {
    const h = rig(
      () =>
        useCountStart({
          warehouseId: 2,
          onClose() {
            closed++;
          },
          onSaved() {
            refreshed++;
          },
        }),
      true,
      true
    );
    let f = h.render();
    await f.submit();
    assert.equal(startMock.mock.callCount(), 0);
    await f.catalogs.locations.reload();
    f = h.render();
    f.setLocationId('7');
    f.setConfirmed(true);
    await h.render().submit();
    f = h.render();
    assert.equal(f.uncertain, true);
    assert.equal(closed, 0);
    assert.equal(refreshed, 1);
    assert.deepEqual(startMock.mock.calls[0].arguments[0], { warehouseId: '2', locationId: '7' });
    await f.submit();
    assert.equal(startMock.mock.callCount(), 1);
  } finally {
    locationMock.mock.restore();
    startMock.mock.restore();
  }
});

test('stock detail preserves read ordering and the reservation release contract', async () => {
  session();
  const calls = [];
  const mocks = ['allocations', 'reservations', 'shortages', 'packages'].map((name) =>
    mock.method(outboundService, name, async (...args) => {
      calls.push([name, ...args]);
      return [];
    })
  );
  const release = mock.method(outboundService, 'releaseOne', async (...args) => {
    calls.push(['release', ...args]);
  });
  try {
    const order = { id: 9, warehouseId: 2, status: 'DRAFT', items: [] };
    const runs = [];
    const actions = {
      async run(permission, label, action) {
        runs.push([permission, label]);
        return action();
      },
    };
    const h = rig(() => useOutboundStockDetails({ order, actions }), true, true);
    await h.render().r.reload();
    assert.deepEqual(calls, [
      ['allocations', 9, 2],
      ['reservations', 9, 2],
      ['shortages', 9, 2],
      ['packages', 9, 2],
    ]);
    await h.render().releaseReservation(11);
    assert.deepEqual(calls.at(-1), ['release', 9, 11, 2]);
    assert.deepEqual(runs, [['OUTBOUND.RELEASE', 'Đã giải phóng khoản giữ.']]);
  } finally {
    mocks.forEach((m) => m.mock.restore());
    release.mock.restore();
  }
});

test('relocation ignores locations returned after the working warehouse changes', async () => {
  session();
  let complete;
  const locationMock = mock.method(
    warehouseLocationService,
    'getLocations',
    () =>
      new Promise((resolve) => {
        complete = resolve;
      })
  );
  try {
    const balance = {
      warehouseId: 2,
      locationId: 1,
      skuId: 5,
      qtyAvailable: '1',
      isBlocked: false,
      lot: { expiryDate: '2020-01-01' },
    };
    const h = rig(() => useInventoryRelocation(balance, []), true, true);
    h.render().openTransfer();
    assert.equal(locationMock.mock.callCount(), 1);
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    complete([{ id: 8, warehouseId: 2, purpose: 'EXPIRED', isActive: true }]);
    await tick();
    const f = h.render();
    assert.equal(f.open, false);
    assert.equal(f.loading, false);
    assert.equal(f.enabled, false);
  } finally {
    locationMock.mock.restore();
  }
});

test('CSV service keeps the scoped read and removes only pagination fields', async () => {
  session();
  const expected = { content: 'sku\nA', fileName: 'inventory.csv', total: 1 };
  const read = mock.method(apiClient, 'read', async () => ({ data: expected }));
  try {
    const response = await readCsvExport('/inventory/export', {
      warehouseId: '2',
      search: 'A',
      page: 3,
      pageSize: 20,
      limit: 10,
      locationId: '7',
    });
    assert.equal(response.data, expected);
    const [endpoint, params, scope] = read.mock.calls[0].arguments;
    assert.equal(endpoint, '/inventory/export');
    assert.deepEqual(params, {
      warehouseId: '2',
      search: 'A',
      page: undefined,
      pageSize: undefined,
      limit: undefined,
      locationId: '7',
    });
    assert.ok(scope);
  } finally {
    read.mock.restore();
  }
});

test('UI files delegate service calls and schema parsing to their feature layers', () => {
  const files = [];
  function walk(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = resolve(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.tsx')) files.push(p);
    }
  }
  walk(resolve('components'));
  walk(resolve('app'));
  for (const e of readdirSync('features', { withFileTypes: true }))
    if (e.isDirectory()) {
      const dir = resolve('features', e.name, 'components');
      try {
        walk(dir);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  const violations = [];
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
    const services = new Set(),
      schemas = new Set();
    for (const n of source.statements)
      if (
        ts.isImportDeclaration(n) &&
        n.importClause?.namedBindings &&
        ts.isNamedImports(n.importClause.namedBindings)
      ) {
        for (const binding of n.importClause.namedBindings.elements) {
          if (
            n.moduleSpecifier.text.includes('/services/') &&
            !binding.isTypeOnly &&
            !n.importClause.isTypeOnly
          )
            services.add(binding.name.text);
          if (n.moduleSpecifier.text.includes('/schemas/') && /Schema$/.test(binding.name.text))
            schemas.add(binding.name.text);
        }
      }
    function visit(n) {
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
        const base = n.expression.expression;
        if (ts.isIdentifier(base) && (services.has(base.text) || schemas.has(base.text)))
          violations.push(`${file}: ${n.expression.getText(source)}`);
      }
      ts.forEachChild(n, visit);
    }
    visit(source);
  }
  assert.deepEqual(violations, []);
});
