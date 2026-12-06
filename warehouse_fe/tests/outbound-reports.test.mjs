import { QueryClientProvider } from '@tanstack/react-query';
import { getQueryClient } from '@/lib/query-client';
import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { AxiosError } from 'axios';
import { useAuthStore } from '@/stores/auth.store';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
import { useOutboundAction } from '@/features/outbound/hooks/use-outbound-action';
import { useOutboundPicking } from '@/features/outbound/hooks/use-outbound-picking';
import { useOutboundCreate } from '@/features/outbound/hooks/use-outbound-create';
import { useOutboundShortage } from '@/features/outbound/hooks/use-outbound-allocation';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { outboundDraftSchema } from '@/features/outbound/schemas/outbound.schema';
import {
  reservePayload,
  pickPayload,
  packPayload,
  packageRemaining,
  shipPayload,
  pickingDocumentCode,
} from '@/features/outbound/utils/outbound.utils';
import { outboundService } from '@/features/outbound/services/outbound.service';
import { reportService } from '@/features/reports/services/report.service';
import {
  ledgerLink,
  parseLedgerFilter,
  ledgerDateRange,
} from '@/features/reports/utils/report.utils';
import { OutboundPackingPanel } from '@/features/outbound/components/outbound-packing-panel';
import { OutboundPickingPanel } from '@/features/outbound/components/outbound-picking-panel';
import { OutboundAllocationPanel } from '@/features/outbound/components/outbound-allocation-panel';
import {
  OutboundProgressStepper,
  outboundWorkflowStep,
} from '@/features/outbound/components/outbound-progress-stepper';
import { apiClient } from '@/lib/api-client';
import { canAccessRoute } from '@/features/auth/utils/permissions';
import { ROUTES } from '@/constants/app';
const allPermissions = [
  'OUTBOUND.READ',
  'OUTBOUND.CREATE',
  'OUTBOUND.ALLOCATE',
  'OUTBOUND.RESERVE',
  'OUTBOUND.RELEASE',
  'OUTBOUND.PICK',
  'OUTBOUND.SHIP',
];
function session(permissions = allPermissions) {
  useAuthStore.getState().setSession({
    user: {
      id: '1002',
      name: 'Operator',
      email: 'operator@example.com',
      permissions: [],
      assignments: ['2', '3'].map((id) => ({
        role: 'WH_MANAGER',
        warehouseId: id,
        warehouse: `Kho ${id}`,
        permissions,
      })),
    },
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}
const approvedPicking = {
  loading: false,
  data: { assignment: { assignedTo: 1002, status: 'APPROVED' }, pickingConflicts: [] },
};
// Exercise handlers across renders with the same state/ref cells and real session context.
function rig(factory, withSession = true) {
  const cells = [];
  let result;
  let index = 0;
  let effects = [];
  let probing = false;
  function Probe() {
    probing = true;
    try {
      result = factory();
    } finally {
      probing = false;
    }
    return null;
  }
  return {
    render() {
      index = 0;
      effects = [];
      const mocks = [
        mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, snapshot) => snapshot()),
        mock.method(reactHooks, 'useState', (initial) => {
          const i = index++;
          if (!(i in cells)) cells[i] = typeof initial === 'function' ? initial() : initial;
          return [
            cells[i],
            (value) => {
              cells[i] = typeof value === 'function' ? value(cells[i]) : value;
            },
          ];
        }),
        mock.method(reactHooks, 'useRef', (initial) => {
          const i = index++;
          if (!(i in cells)) cells[i] = { current: initial };
          return cells[i];
        }),
        mock.method(reactHooks, 'useEffect', (effect) => {
          if (probing) effects.push(effect);
        }),
      ];
      try {
        renderToStaticMarkup(
          withSession
            ? createElement(WmsSessionProvider, null, createElement(Probe))
            : createElement(Probe)
        );
      } finally {
        mocks.forEach((m) => m.mock.restore());
      }
      return result;
    },
    effects: () => effects,
  };
}
const staging = {
  id: 8,
  warehouseId: 2,
  code: 'STAGING-8',
  fullPath: 'WH/STAGING-8',
  isActive: true,
  locationType: 'BIN',
  purpose: 'STAGING',
};
function allocation(id = 11, patch = {}) {
  return {
    id,
    inventoryId: 50,
    quantity: '3.5',
    pickedQuantity: '1',
    packedQuantity: '0',
    shippedQuantity: '0',
    status: 'RESERVED',
    inventory: {
      id: 50,
      lotId: 7,
      location: { id: 4, code: 'BIN-4', fullPath: 'WH/BIN-4' },
      lot: { id: 7, lotNo: 'LOT-7', expiryDate: '2026-10-20T00:00:00Z' },
    },
    stagingInventory: { id: 70, locationId: 8, location: { id: 8, code: 'STAGING-8' } },
    reservation: { id: 9, status: 'ACTIVE', quantity: '2.5' },
    ...patch,
  };
}
function order(patch = {}) {
  return {
    id: 1,
    orderId: 1,
    orderNo: 'SO-1',
    warehouseId: 2,
    status: 'PICKING',
    customerName: 'Customer',
    customerPhone: null,
    shippingAddress: 'Address',
    deliveryDate: null,
    note: null,
    carrierName: null,
    trackingNumber: null,
    items: [
      {
        id: 21,
        lineId: 21,
        skuId: 3,
        sku: { id: 3, skuCode: 'SKU-3', name: 'Tomato' },
        baseQuantity: '3.5',
        targetQuantity: '3.5',
        allocatedQuantity: 3.5,
        reservedQuantity: 2.5,
        shortageQuantity: 0,
        allocations: [allocation()],
        shortageActions: [],
      },
    ],
    pickTask: {
      id: 40,
      taskNo: 'PT-1',
      status: 'IN_PROGRESS',
      items: [{ id: 1, allocationId: 11, sequence: 1 }],
    },
    packages: [],
    backorders: [],
    progress: {
      requiredQuantity: 3.5,
      pickedQuantity: 1,
      packedQuantity: 0,
      shippedQuantity: 0,
      pickingPercent: 28.57,
    },
    ...patch,
  };
}
const draft = {
  orderNo: ' SO-NEW ',
  customerName: ' Customer ',
  customerPhone: '',
  shippingAddress: ' Address ',
  deliveryDate: '',
  note: '',
  items: [{ skuId: '3', quantity: '1.2345', unitPrice: '0' }],
};

test('picking document code uses saved putaway references and never substitutes a generated PICK code', () => {
  const task = order().pickTask;
  assert.equal(pickingDocumentCode({ ...task, putawayTaskNos: ['PA-TOMATO-02'] }), 'PA-TOMATO-02');
  assert.equal(
    pickingDocumentCode({ ...task, putawayTaskNos: ['PA-01', 'PA-02', 'PA-01', ''] }),
    'PA-01, PA-02'
  );
  assert.equal(pickingDocumentCode({ ...task, putawayTaskNos: [] }), 'Chưa có phiếu cất hàng');
  assert.equal(pickingDocumentCode(task), 'Chưa có phiếu cất hàng');
});

test('outbound picking progress renders real putaway codes and retains the picking task identity', () => {
  session([]);
  const saved = order();
  saved.pickTask = {
    ...saved.pickTask,
    taskNo: 'PICK-internal',
    putawayTaskNos: ['PA-TOMATO-01', 'PA-TOMATO-02'],
  };
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_sub, get) => get());
  let markup;
  try {
    markup = renderToStaticMarkup(
      createElement(
        WmsSessionProvider,
        null,
        createElement(OutboundPickingPanel, {
          order: saved,
          staging: [],
          actions: { busy: false },
          approval: approvedPicking,
        })
      )
    );
  } finally {
    snapshot.mock.restore();
  }
  assert.match(markup, /PA-TOMATO-01, PA-TOMATO-02/);
  assert.doesNotMatch(markup, /PICK-internal/);
  assert.equal(saved.pickTask.id, 40);
});

test('outbound validation accepts produce decimals, trims fields and rejects invalid precision/IDs/empty orders', () => {
  const parsed = outboundDraftSchema.parse(draft);
  assert.equal(parsed.items[0].quantity, '1.2345');
  assert.equal(parsed.orderNo, 'SO-NEW');
  for (const item of [
    { quantity: '0' },
    { quantity: '-1' },
    { quantity: '1.23456' },
    { quantity: '1e2' },
    { skuId: '' },
    { skuId: '1.5' },
    { unitPrice: '-1' },
  ])
    assert.equal(
      outboundDraftSchema.safeParse({ ...draft, items: [{ ...draft.items[0], ...item }] }).success,
      false
    );
  for (const fields of [
    { orderNo: ' ' },
    { customerName: ' ' },
    { shippingAddress: '' },
    { deliveryDate: 'bad' },
    { items: [] },
  ])
    assert.equal(outboundDraftSchema.safeParse({ ...draft, ...fields }).success, false);
});
test('reservation groups repeated inventory across lines and excludes released allocation history', () => {
  const o = order();
  o.items.push({
    ...o.items[0],
    id: 22,
    allocations: [
      allocation(12, { quantity: '0.25' }),
      allocation(13, { status: 'RELEASED', quantity: '999' }),
    ],
  });
  assert.deepEqual(reservePayload(o), {
    warehouseId: 2,
    orderNo: 'SO-1',
    allocations: [{ inventoryId: 50, quantity: 3.75 }],
  });
});
test('pick payload identifies allocation, supports partial quantity, and rejects wrong staging or excessive picks', () => {
  const o = order();
  assert.deepEqual(pickPayload(o, staging, { 11: '0.5' }, 'request-1').picks, [
    { allocationId: 11, inventoryId: 50, pickedQuantity: 0.5 },
  ]);
  for (const l of [
    undefined,
    { ...staging, warehouseId: 3 },
    { ...staging, purpose: 'STORAGE' },
    { ...staging, isActive: false },
    { ...staging, id: 9 },
    { ...staging, locationType: 'RACK' },
  ])
    assert.throws(() => pickPayload(o, l, { 11: '1' }, 'key'));
  assert.throws(() => pickPayload(o, staging, { 11: '2.5001' }, 'key'));
  assert.throws(() => pickPayload(o, staging, {}, 'key'));
});
test('packing deducts draft packages and never consumes released inventory or more than picked stock', () => {
  const o = order({
    status: 'STAGED',
    packages: [
      { id: 1, status: 'DRAFT', items: [{ allocationId: 11, quantity: '0.75' }] },
      { id: 2, status: 'CANCELLED', items: [{ allocationId: 11, quantity: '10' }] },
    ],
  });
  assert.equal(packageRemaining(o, o.items[0].allocations[0]), 0.25);
  assert.equal(packPayload(o, { 11: '0.25' }, 'PKG-1', '2.5', 'label').weight, 2.5);
  assert.throws(() => packPayload(o, { 11: '0.3' }, 'PKG-1', '', ''));
  assert.throws(() => packPayload(o, {}, 'PKG-1', '', ''));
});
test('shipping uses completed package amounts grouped by SKU/lot and the persisted staging bin', () => {
  const o = order({ status: 'PACKED' });
  o.items[0].allocations = [
    allocation(11, { packedQuantity: '1.5' }),
    allocation(12, { packedQuantity: '2' }),
  ];
  assert.deepEqual(shipPayload(o, ' Carrier ', ' TRACK ').items, [
    { skuId: 3, lotId: 7, quantity: 3.5 },
  ]);
  assert.equal(shipPayload(o, 'Carrier', '').stagingLocationId, 8);
  assert.throws(() => shipPayload({ ...o, status: 'STAGED' }, 'Carrier', ''));
  assert.throws(() => shipPayload(o, ' ', 'TRACK'));
  assert.throws(() => shipPayload(o, 'Carrier', 'X'.repeat(101)));
});
test('outbound service uses persisted detail and warehouse-scoped package/picking/release endpoints', async () => {
  const calls = [];
  const get = mock.method(apiClient, 'get', async (...args) => {
    calls.push(['GET', ...args]);
    return { data: { items: [], pagination: { total: 0 } } };
  });
  const post = mock.method(apiClient, 'post', async (...args) => {
    calls.push(['POST', ...args]);
    return { data: { id: 1 } };
  });
  try {
    await outboundService.list({ warehouseId: 2, page: 1, pageSize: 10 });
    await outboundService.get(1, 2);
    await outboundService.startPick(40, 2);
    await outboundService.release(1, 2);
    await outboundService.confirmPack(5, 2);
    await outboundService.cancelPack(5, 2);
    assert.deepEqual(calls.slice(0, 2), [
      ['GET', '/outbound/orders', { warehouseId: 2, page: 1, pageSize: 10 }],
      ['GET', '/outbound/orders/1', { warehouseId: 2 }],
    ]);
    assert.deepEqual(calls.slice(2), [
      ['POST', '/outbound/pick-tasks/40/start?warehouseId=2', {}],
      ['POST', '/outbound/orders/1/release?warehouseId=2', {}],
      ['POST', '/outbound/packages/5/confirm?warehouseId=2', {}],
      ['POST', '/outbound/packages/5/cancel?warehouseId=2', {}],
    ]);
  } finally {
    get.mock.restore();
    post.mock.restore();
  }
});
test('report services preserve server pagination and filters without expired-risk filtering', async () => {
  const get = mock.method(apiClient, 'get', async () => ({
    data: { pagination: { total: 42, page: 2, limit: 10, totalPages: 5 } },
  }));
  try {
    const q = { warehouseId: 2, page: 2, limit: 10, skuId: 3, locationId: 4 };
    assert.equal((await reportService.inventory(q)).pagination.total, 42);
    await reportService.ledger({ ...q, lotId: 7, ...ledgerDateRange('2026-10-01', '2026-10-07') });
    assert.equal(get.mock.calls[0].arguments[0], '/reports/inventory-visual');
    assert.equal(get.mock.calls[1].arguments[0], '/reports/stock-ledger-history');
    assert.equal(get.mock.calls[1].arguments[1].toDate, '2026-10-07T23:59:59.999+07:00');
    assert.equal('expiryRisk' in get.mock.calls[0].arguments[1], false);
  } finally {
    get.mock.restore();
  }
});
test('matrix links scope ledger to the same warehouse, SKU, bin and lot; invalid URL filters rejected', () => {
  const row = {
    warehouseId: 2,
    sku: { id: 3 },
    location: { id: 4 },
    lot: { id: 7, lotNo: 'LOT & 7' },
  };
  const url = new URL(ledgerLink(row), 'http://localhost');
  assert.equal(url.pathname, ROUTES.LEDGER);
  assert.equal(url.searchParams.get('lotNo'), 'LOT & 7');
  assert.deepEqual(parseLedgerFilter(Object.fromEntries(url.searchParams)), {
    warehouseId: 2,
    skuId: 3,
    locationId: 4,
    lotId: 7,
    lotNo: 'LOT & 7',
  });
  assert.equal(
    parseLedgerFilter({ skuId: '-1', locationId: ['4', '5'], warehouseId: 'NaN' }).skuId,
    undefined
  );
  assert.throws(() => ledgerDateRange('2026-10-07', '2026-10-01'));
  for (const route of [ROUTES.LEDGER, ROUTES.REPORTS]) {
    assert.equal(canAccessRoute(new Set(['REPORT.READ']), route), true);
    assert.equal(canAccessRoute(new Set(['INVENTORY.READ']), route), false);
  }
});
test('action guard blocks missing permission, rapid double submissions, stale warehouse and logged-out session', async () => {
  session([]);
  let sends = 0;
  let reads = 0;
  const h = rig(() =>
    useOutboundAction(2, () => {
      reads++;
    })
  );
  let action = h.render();
  assert.equal(
    await action.run('OUTBOUND.PICK', 'Done', async () => {
      sends++;
    }),
    'blocked'
  );
  session();
  action = h.render();
  let finish;
  const pending = new Promise((r) => {
    finish = r;
  });
  const first = action.run('OUTBOUND.PICK', 'Done', async () => {
    sends++;
    await pending;
  });
  assert.equal(
    await action.run('OUTBOUND.PICK', 'Done', async () => {
      sends++;
    }),
    'blocked'
  );
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
  finish();
  await first;
  assert.equal(reads, 0);
  assert.equal(
    await action.run('OUTBOUND.PICK', 'Done', async () => {
      sends++;
    }),
    'blocked'
  );
  useAuthStore.getState().clearSession();
  assert.equal(
    await action.run('OUTBOUND.PICK', 'Done', async () => {
      sends++;
    }),
    'blocked'
  );
  assert.equal(sends, 1);
});
test('ambiguous non-idempotent mutation rereads server; pick retry preserves original request key and payload', async () => {
  session();
  let reads = 0;
  const h = rig(() =>
    useOutboundAction(2, () => {
      reads++;
    })
  );
  let a = h.render();
  assert.equal(
    await a.run('OUTBOUND.CREATE', 'Done', async () => {
      throw new Error('timeout');
    }),
    'unknown'
  );
  assert.equal(reads, 1);
  let attempt = 0;
  const calls = [];
  const request = mock.method(outboundService, 'confirmPick', async (payload) => {
    calls.push(payload);
    if (attempt++ === 0) throw new Error('timeout');
    return order();
  });
  try {
    const p = rig(() => {
      const actions = useOutboundAction(2, () => {
        reads++;
      });
      return useOutboundPicking(order(), [staging], actions, approvedPicking);
    });
    let picking = p.render();
    picking.setValues({ 11: '0.5' });
    picking = p.render();
    await picking.confirm();
    assert.equal(reads, 1);
    picking = p.render();
    assert.equal(picking.retry, true);
    picking.setValues({ 11: '2' });
    picking = p.render();
    await picking.confirm();
    assert.equal(reads, 2);
    assert.deepEqual(calls[1], calls[0]);
    assert.equal(calls[0].picks[0].pickedQuantity, 0.5);
    assert.ok(calls[0].requestKey);
    assert.equal(p.render().retry, false);
  } finally {
    request.mock.restore();
  }
});
test('server validation error clears cached pick request so a corrected quantity gets a new key', async () => {
  session();
  const calls = [];
  let attempt = 0;
  const request = mock.method(outboundService, 'confirmPick', async (payload) => {
    calls.push(payload);
    if (attempt++ === 0)
      throw new AxiosError('Conflict', undefined, undefined, undefined, {
        status: 409,
        data: { message: 'Stock changed' },
      });
    return order();
  });
  try {
    const p = rig(() => {
      const a = useOutboundAction(2, () => {});
      return useOutboundPicking(order(), [staging], a, approvedPicking);
    });
    let pick = p.render();
    pick.setValues({ 11: '0.5' });
    pick = p.render();
    await pick.confirm();
    pick = p.render();
    pick.setValues({ 11: '0.25' });
    pick = p.render();
    await pick.confirm();
    assert.notEqual(calls[0].requestKey, calls[1].requestKey);
    assert.equal(calls[1].picks[0].pickedQuantity, 0.25);
  } finally {
    request.mock.restore();
  }
});
test('create persists exact base quantities and does not open an old-warehouse order after scope changes', async () => {
  session();
  let created = 0;
  let finish;
  const request = mock.method(
    outboundService,
    'createOrder',
    async () =>
      new Promise((r) => {
        finish = r;
      })
  );
  try {
    const h = rig(() =>
      useOutboundCreate(
        2,
        [
          {
            id: 3,
            status: 'ACTIVE',
            units: [
              {
                uomId: 4,
                code: 'KG',
                name: 'Kilogram',
                isBase: true,
                conversionType: 'FIXED',
                factorToBase: 1,
                isActive: true,
              },
            ],
          },
        ],
        () => {
          created++;
        }
      )
    );
    let create = h.render();
    for (const [k, v] of Object.entries(draft)) if (k !== 'items') create.set(k, v);
    create.setLines([{ key: 1, ...draft.items[0] }]);
    create = h.render();
    const sending = create.submit();
    assert.equal(request.mock.callCount(), 1);
    assert.equal(request.mock.calls[0].arguments[0].items[0].quantity, '1.2345');
    assert.equal(request.mock.calls[0].arguments[0].orderNo, 'SO-NEW');
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    finish(order());
    await sending;
    assert.equal(created, 0);
  } finally {
    request.mock.restore();
  }
});
test('expiry-tracked order requires a delivery date before sending the create request', async () => {
  session();
  const request = mock.method(outboundService, 'createOrder', async () => order());
  try {
    const h = rig(() =>
      useOutboundCreate(2, [{ id: 3, status: 'ACTIVE', isExpiryTracked: true }], () => {})
    );
    let create = h.render();
    for (const [key, value] of Object.entries(draft)) if (key !== 'items') create.set(key, value);
    create.setLines([{ key: 1, ...draft.items[0] }]);
    create = h.render();
    await create.submit();
    assert.equal(request.mock.callCount(), 0);
    assert.match(h.render().error, /ngày giao/);
  } finally {
    request.mock.restore();
  }
});
test('shortage uses lineId to distinguish duplicate SKU lines and backend CREATE permission', async () => {
  session(['OUTBOUND.CREATE']);
  const request = mock.method(outboundService, 'handleShortage', async () => ({}));
  try {
    const h = rig(() => {
      const a = useOutboundAction(2, () => {});
      return useOutboundShortage({ ...order(), status: 'RESERVED' }, 22, 3, a);
    });
    const shortage = h.render();
    await shortage.submit();
    assert.equal(request.mock.calls[0].arguments[0].lineId, 22);
    assert.equal(request.mock.calls[0].arguments[0].action, 'SHORT_SHIP');
  } finally {
    request.mock.restore();
  }
});
test('scoped queries hide old-warehouse data and ignore stale responses, including failed refetches', async () => {
  let key = 'warehouse:2';
  let enabled = true;
  let finishOld;
  let calls = 0;
  let fail = false;
  const fetcher = async () => {
    if (fail) throw new Error('Report unavailable');
    calls++;
    return calls === 1
      ? new Promise((r) => {
          finishOld = r;
        })
      : { warehouse: 3 };
  };
  const h = rig(() => useScopedResource(key, enabled, fetcher), false);
  let r = h.render();
  const old = r.reload();
  key = 'warehouse:3';
  r = h.render();
  assert.equal(r.data, undefined);
  await r.reload();
  finishOld({ warehouse: 2 });
  await old;
  r = h.render();
  assert.equal(r.data.warehouse, 3);
  fail = true;
  await r.reload();
  r = h.render();
  assert.equal(r.data, undefined);
  assert.equal(r.error, 'Report unavailable');
  enabled = false;
  r = h.render();
  assert.equal(r.data, undefined);
  assert.equal(r.loading, false);
});
test('packing uses PICK permission, appears after full picking, and shortage respects CREATE separately', () => {
  session(['OUTBOUND.PICK']);
  const actions = { busy: false, run: async () => {}, validationError: () => {} };
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_sub, get) => get());
  try {
    const render = (component) =>
      renderToStaticMarkup(
        createElement(
          QueryClientProvider,
          { client: getQueryClient() },
          createElement(WmsSessionProvider, null, component)
        )
      );
    let html = render(
      createElement(OutboundPackingPanel, { order: order({ status: 'STAGED' }), actions })
    );
    assert.match(html, /Tạo kiện nháp/);
    assert.doesNotMatch(html, /Xác nhận xuất kho/);
    html = render(
      createElement(OutboundPackingPanel, { order: order({ status: 'PICKING' }), actions })
    );
    assert.doesNotMatch(html, /Tạo kiện nháp/);
    const o = order({ status: 'SHORTAGE', pickTask: null });
    o.items[0].shortageQuantity = 1;
    html = render(createElement(OutboundAllocationPanel, { order: o, actions, skus: [] }));
    assert.match(html, /Sản phẩm/);
    assert.match(html, /Yêu cầu/);
    assert.match(html, /Cần xuất/);
    assert.match(html, /Đã phân bổ/);
    assert.match(html, /Đang giữ/);
    assert.doesNotMatch(html, /Áp dụng phương án/);
  } finally {
    snapshot.mock.restore();
  }
});

test('outbound progress stepper maps each workflow phase and exposes the active step', () => {
  assert.equal(outboundWorkflowStep('DRAFT'), 1);
  assert.equal(outboundWorkflowStep('RESERVED'), 2);
  assert.equal(outboundWorkflowStep('PACKED'), 3);
  assert.equal(outboundWorkflowStep('SHIPPED'), 4);
  assert.equal(outboundWorkflowStep('CANCELLED'), 0);
  const html = renderToStaticMarkup(createElement(OutboundProgressStepper, { status: 'PICKING' }));
  assert.match(html, /aria-label="Tiến trình xuất hàng"/);
  assert.match(html, /aria-current="step"/);
  assert.match(html, /1\. Phân bổ/);
  assert.match(html, /2\. Soạn hàng/);
  assert.match(html, /3\. Đóng gói &amp; xuất kho/);
});

test('saved order picking resumes via distinct create/start commands after reopening', async () => {
  session(['OUTBOUND.PICK']);
  const create = mock.method(outboundService, 'createPickTask', async () => ({ id: 40 }));
  const start = mock.method(outboundService, 'startPick', async () => ({}));
  try {
    let o = order({ status: 'RESERVED', pickTask: null });
    const h = rig(() => {
      const a = useOutboundAction(2, () => {});
      return useOutboundPicking(o, [staging], a, approvedPicking);
    });
    let p = h.render();
    await p.createTask();
    assert.deepEqual(create.mock.calls[0].arguments, [{ warehouseId: 2, orderNo: 'SO-1' }]);
    o = order({
      status: 'RESERVED',
      pickTask: {
        id: 40,
        taskNo: 'PT-1',
        status: 'REQUESTED',
        items: [{ allocationId: 11, sequence: 1 }],
      },
    });
    p = h.render();
    await p.start();
    assert.deepEqual(start.mock.calls[0].arguments, [40, 2]);
  } finally {
    create.mock.restore();
    start.mock.restore();
  }
});

test('picking blocks start/confirmation until this employee has approval and an exclusive BIN', async () => {
  session(['OUTBOUND.PICK']);
  const start = mock.method(outboundService, 'startPick', async () => ({}));
  const confirm = mock.method(outboundService, 'confirmPick', async () => ({}));
  let approval = { loading: true };
  const h = rig(() =>
    useOutboundPicking(
      order(),
      [staging],
      useOutboundAction(2, () => {}),
      approval
    )
  );
  try {
    for (const state of [
      { loading: true },
      { loading: false, data: { assignment: null, pickingConflicts: [] } },
      {
        loading: false,
        data: {
          assignment: { assignedTo: 1002, status: 'PENDING_APPROVAL' },
          pickingConflicts: [],
        },
      },
      {
        loading: false,
        data: { assignment: { assignedTo: 1003, status: 'APPROVED' }, pickingConflicts: [] },
      },
      {
        loading: false,
        data: {
          assignment: { assignedTo: 1002, status: 'APPROVED' },
          pickingConflicts: [{ locationId: 8, orderNo: 'SO-OTHER' }],
        },
      },
    ]) {
      approval = state;
      const picking = h.render();
      assert.equal(Boolean(picking.active), false);
      assert.equal(await picking.start(), 'blocked');
      await picking.confirm();
    }
    assert.equal(start.mock.callCount(), 0);
    assert.equal(confirm.mock.callCount(), 0);
    approval = approvedPicking;
    assert.equal(h.render().active, true);
    await h.render().start();
    assert.equal(start.mock.callCount(), 1);
  } finally {
    start.mock.restore();
    confirm.mock.restore();
  }
});

test('picking shortage requires a positive actual missing quantity and retains its request key when result is uncertain', async () => {
  session(['OUTBOUND.CREATE']);
  const request = mock.method(outboundService, 'handleShortage', async () => {
    throw new AxiosError('Network unavailable');
  });
  try {
    const h = rig(() =>
      useOutboundShortage(
        { ...order(), status: 'PICKING' },
        22,
        3,
        useOutboundAction(2, () => {})
      )
    );
    let f = h.render();
    await f.submit();
    assert.equal(request.mock.callCount(), 0);
    f.setMissingQuantity('3');
    f = h.render();
    await f.submit();
    const key = request.mock.calls[0].arguments[0].requestKey;
    assert.equal(request.mock.calls[0].arguments[0].missingQuantity, '3');
    assert.ok(key);
    f = h.render();
    assert.equal(f.uncertain, true);
    await f.submit();
    assert.equal(request.mock.calls[1].arguments[0].requestKey, key);
    f.setMissingQuantity('2');
    f = h.render();
    await f.submit();
    assert.equal(request.mock.callCount(), 2);
  } finally {
    request.mock.restore();
  }
});
