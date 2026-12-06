import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import axios from 'axios';
import { rig } from './helpers/wms-rig.mjs';
import { useAuthStore } from '@/stores/auth.store';
import { useOutboundPacking } from '@/features/outbound/hooks/use-outbound-packing';
import { useOutboundAction } from '@/features/outbound/hooks/use-outbound-action';
import { outboundService } from '@/features/outbound/services/outbound.service';
import { clearQueryCache } from '@/lib/query-client';
function session() {
  useAuthStore.getState().setSession({
    user: {
      id: 'dispatch-test',
      name: 'Test',
      email: 'test@example.com',
      permissions: [],
      assignments: [
        {
          role: 'SHIPPER',
          warehouseId: '2',
          warehouse: 'Kho 2',
          permissions: ['OUTBOUND.READ', 'OUTBOUND.SHIP'],
        },
      ],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}
test('an uncertain dispatch retries the original package IDs, payload and requestId without automatic write retries', async () => {
  session();
  let saved = 0;
  const order = {
    id: 1,
    orderNo: 'SO-1',
    warehouseId: 2,
    status: 'PACKED',
    carrierName: '',
    items: [],
    packages: [
      { id: '9007199254740993', status: 'PACKED', items: [] },
      { id: '9007199254740995', status: 'PACKED', items: [] },
    ],
  };
  let attempts = 0;
  const dispatch = mock.method(outboundService, 'dispatch', async () => {
    attempts++;
    if (attempts === 1) throw new axios.AxiosError('Network Error', 'ERR_NETWORK');
    return {};
  });
  try {
    const h = rig(
      () =>
        useOutboundPacking(
          order,
          useOutboundAction(2, () => {
            saved++;
          })
        ),
      true,
      false,
      true
    );
    let state = h.render();
    state.togglePackage('9007199254740993');
    state.setCarrier('Carrier A');
    await h.render().ship();
    assert.equal(attempts, 1);
    assert.equal(saved, 0);
    assert.equal(h.render().dispatchUncertain, true);
    h.render().togglePackage('9007199254740995');
    h.render().setCarrier('Changed carrier');
    await h.render().ship();
    assert.deepEqual(dispatch.mock.calls[1].arguments[0], dispatch.mock.calls[0].arguments[0]);
    assert.deepEqual(dispatch.mock.calls[0].arguments[0].packageIds, ['9007199254740993']);
    assert.equal(dispatch.mock.calls[0].arguments[0].carrierName, 'Carrier A');
    assert.equal(saved, 1);
    assert.equal(h.render().dispatchUncertain, false);
    assert.deepEqual(h.render().selectedPackages, []);
  } finally {
    dispatch.mock.restore();
    clearQueryCache();
  }
});
