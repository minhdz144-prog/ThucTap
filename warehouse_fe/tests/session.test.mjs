import './storage.mjs';
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { useAuthStore } from '@/stores/auth.store';
import { ROUTES } from '@/constants/app';
import { canAccessRoute } from '@/features/auth/utils/permissions';
import { WmsSessionProvider, useWmsSession } from '@/features/auth/context/session-context';

const user = {
  id: 'test-user',
  name: 'Nguyễn Văn An',
  email: 'test@example.com',
  permissions: [],
  assignments: [
    { role: 'RECEIVER', warehouseId: '1', warehouse: 'Kho 1', permissions: ['INBOUND.CREATE'] },
    { role: 'VIEWER', warehouseId: '2', warehouse: 'Kho 2', permissions: ['INVENTORY.READ'] },
  ],
};

function readSession() {
  let value;
  function Probe() {
    value = useWmsSession();
    return null;
  }
  // Read the browser snapshot for this client provider; SSR intentionally starts unauthenticated.
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, getSnapshot) =>
    getSnapshot()
  );
  try {
    renderToStaticMarkup(createElement(WmsSessionProvider, null, createElement(Probe)));
  } finally {
    snapshot.mock.restore();
  }
  return value;
}

test('warehouse selection scopes permissions and roles to effective assignments', () => {
  useAuthStore
    .getState()
    .setSession({ user, accessToken: 'test-access', refreshToken: 'test-refresh' });
  let session = readSession();
  assert.equal(session.user.initials, 'NA');
  assert.equal(session.workingWarehouse.id, '1');
  assert.equal(session.can('INBOUND.CREATE'), true);
  assert.equal(session.can('INVENTORY.READ'), false);
  session.setWorkingWarehouse('warehouse:2');
  session = readSession();
  assert.equal(session.workingWarehouse.id, '2');
  assert.equal(session.can('INBOUND.CREATE'), false);
  assert.equal(session.canAccess(ROUTES.INVENTORY), true);
  assert.deepEqual(session.roles, ['viewer']);
});

test('global assignments combine with warehouse permissions and role priority', () => {
  useAuthStore.getState().setSession({
    user: {
      ...user,
      assignments: [
        ...user.assignments,
        { role: 'ADMIN', warehouseId: null, warehouse: null, permissions: ['USER.READ'] },
      ],
    },
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
  });
  useAuthStore.getState().setWorkingWarehouseKey('all');
  const session = readSession();
  assert.equal(session.workingWarehouse.key, 'all');
  assert.equal(session.user.role, 'admin');
  assert.equal(session.can('USER.READ'), true);
  assert.equal(session.can('INBOUND.CREATE'), true);
  assert.equal(session.can('INVENTORY.READ'), true);
});

test('global users can select discovered warehouses while permissions stay scoped', () => {
  useAuthStore.getState().setSession({
    user: {
      ...user,
      assignments: [
        ...user.assignments,
        { role: 'ADMIN', warehouseId: null, warehouse: null, permissions: ['USER.READ'] },
      ],
    },
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
  });
  useAuthStore.getState().setAvailableWarehouses([
    { id: '1', code: 'WH1', name: 'Kho 1' },
    { id: '2', code: 'WH2', name: 'Kho 2' },
  ]);
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  const session = readSession();
  assert.equal(session.workingWarehouse.id, '2');
  assert.equal(session.can('USER.READ'), true);
  assert.equal(session.can('INBOUND.CREATE'), false);
  assert.equal(session.warehouses.length, 3);
});

test('session refresh preserves warehouse selection for the same user; switching users and logout clear it', () => {
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  useAuthStore
    .getState()
    .setSession({ user, accessToken: 'renewed', refreshToken: 'renewed-refresh' });
  assert.equal(useAuthStore.getState().workingWarehouseKey, 'warehouse:2');
  useAuthStore.getState().setSession({
    user: { ...user, id: 'different-user' },
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
  });
  assert.equal(useAuthStore.getState().workingWarehouseKey, null);
  useAuthStore.getState().clearSession();
  assert.equal(useAuthStore.getState().accessToken, null);
  assert.equal(useAuthStore.getState().refreshToken, null);
  assert.equal(useAuthStore.getState().user, null);
  assert.equal(useAuthStore.getState().isAuthenticated, false);
});

test('route permission mapping keeps dashboard, aliases, denied and unknown routes', () => {
  assert.equal(canAccessRoute(new Set(), ROUTES.DASHBOARD), false);
  assert.equal(canAccessRoute(new Set(['INBOUND.CREATE']), ROUTES.DASHBOARD), true);
  assert.equal(canAccessRoute(new Set(['PUTAWAY.CREATE']), ROUTES.INBOUND), true);
  assert.equal(canAccessRoute(new Set(['STOCK.READ']), ROUTES.INVENTORY), true);
  assert.equal(canAccessRoute(new Set(['INBOUND.CREATE']), ROUTES.USERS), false);
  assert.equal(canAccessRoute(new Set(['USER.READ']), '/unknown'), false);
});
