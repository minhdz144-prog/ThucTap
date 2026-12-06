import './storage.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { rig } from './helpers/wms-rig.mjs';
import { useAuthStore } from '@/stores/auth.store';
import { useWmsSession } from '@/features/auth/context/session-context';
test('a saved warehouse selection survives catalog loading so a copied page URL is not reset on reload', () => {
  useAuthStore.getState().setSession({
    user: {
      id: 'scope-load',
      name: 'Test',
      email: 'scope@example.com',
      permissions: [],
      assignments: [
        { role: 'ADMIN', warehouseId: null, warehouse: null, permissions: ['INBOUND.CREATE'] },
      ],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  const h = rig(() => useWmsSession());
  assert.equal(h.render().workingWarehouse.key, 'warehouse:2');
  assert.equal(h.render().workingWarehouse.id, '2');
  useAuthStore.getState().setAvailableWarehouses([{ id: '2', name: 'Kho 2' }]);
  assert.equal(h.render().workingWarehouse.key, 'warehouse:2');
  assert.equal(h.render().workingWarehouse.name, 'Kho 2');
});
