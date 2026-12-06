import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';
import { PERMISSION_CODES, MOVEMENT_STATUS, UOM_TYPE } from '@/constants';
import { rig } from './helpers/wms-rig.mjs';
import { warehouseWorkflowService } from '@/features/warehouse-workflows/services/warehouse-workflow.service';
import { skuSchema } from '@/features/master-data/schemas/master-data';
import { EMPTY_SKU } from '@/constants';
import { movementDocumentService as movement } from '@/features/warehouse-workflows/services/movement-document.service';
import {
  movementDocumentSchema,
  movementCanAct,
} from '@/features/warehouse-workflows/utils/movement-document';
import { useMovementEditor } from '@/features/warehouse-workflows/hooks/use-movement-editor';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import { warehouseLocationService } from '@/features/locations/services/warehouse-location.service';
import { outboundService } from '@/features/outbound/services/outbound.service';
import { useCatchWeight } from '@/features/outbound/hooks/use-catch-weight';
import { useOutboundAction } from '@/features/outbound/hooks/use-outbound-action';
import { userManagementService } from '@/features/users/services/user-management.service';
import { useUserAccount } from '@/features/users/hooks/use-user-account';
import { userAccountSchema } from '@/features/users/schemas/user-account';
import { inboundService } from '@/features/inbound/services/inbound.service';
import { useCreateInbound } from '@/features/inbound/hooks/use-create-inbound';
import { useOutboundCreate } from '@/features/outbound/hooks/use-outbound-create';
import { deliveryDateForInput } from '@/features/outbound/utils/outbound-draft.utils';
function session(permissions = PERMISSION_CODES) {
  useAuthStore.getState().setSession({
    user: {
      id: 'operator',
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
    accessToken: 'test',
    refreshToken: 'refresh',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}

test('editing an order preserves its UoM, sends cleared metadata and does not create a second order', async () => {
  session();
  // The edit requires a future delivery date; keep this fixture valid as time advances.
  const deliveryDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
  deliveryDate.setUTCSeconds(0, 0);
  const original = {
    id: 7,
    warehouseId: 2,
    orderNo: 'SO-7',
    status: 'DRAFT',
    customerName: 'Customer',
    customerPhone: '123',
    shippingAddress: 'Address',
    deliveryDate: deliveryDate.toISOString(),
    note: 'Old',
    items: [
      {
        skuId: 3,
        requestedQuantity: '2',
        unitPrice: '25',
        uomId: 4,
        uom: { code: 'BOX' },
        allocations: [],
      },
    ],
  };
  const edit = mock.method(outboundService, 'editOrder', async () => original),
    create = mock.method(outboundService, 'createOrder', async () => {});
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
      () => {},
      original
    )
  );
  try {
    let f = h.render();
    f.set('customerPhone', '');
    f.set('note', '');
    await h.render().submit();
    assert.equal(edit.mock.callCount(), 1);
    assert.equal(create.mock.callCount(), 0);
    const request = edit.mock.calls[0].arguments[1];
    assert.equal(request.customerPhone, '');
    assert.equal(request.note, '');
    assert.equal(request.deliveryDate, original.deliveryDate);
    assert.deepEqual(request.items, [
      { skuId: 3, quantity: '2', unitPrice: '25', minimumShelfLifeDays: 2, uomId: 4 },
    ]);
    original.status = 'SHIPPED';
    await h.render().submit();
    assert.equal(edit.mock.callCount(), 1);
  } finally {
    edit.mock.restore();
    create.mock.restore();
  }
});
test('saved UTC delivery dates become valid native local datetime values across calendar boundaries', () => {
  const old = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Ho_Chi_Minh';
    assert.equal(deliveryDateForInput('2026-10-07T20:30:00.000Z'), '2026-10-08T03:30');
    assert.equal(deliveryDateForInput(null), '');
    assert.equal(deliveryDateForInput('invalid'), '');
  } finally {
    if (old === undefined) delete process.env.TZ;
    else process.env.TZ = old;
  }
});
async function effects(h) {
  h.effects().forEach((f) => f());
  await setImmediate();
  await setImmediate();
}
const line = {
  skuId: '3',
  fromLocationId: '4',
  toLocationId: '5',
  quantity: '1.2500',
  lotId: '9',
  lotNo: ' LOT-1 ',
  uomId: '',
};
const body = {
  warehouseId: 2,
  taskNo: 'TR-1',
  note: 'Test',
  items: [
    { skuId: 3, fromLocationId: 4, toLocationId: 5, quantity: 1.25, lotId: 9, lotNo: 'LOT-1' },
  ],
};
test('movement APIs preserve document IDs, warehouse scope and each lifecycle action for both kinds', async () => {
  for (const [kind, base] of [
    ['putaway', '/inbound/putaway/tasks'],
    ['transfer', '/transfer/requests'],
  ]) {
    const cases = [
      [
        () => movement.list(kind, { warehouseId: 2, page: 1, pageSize: 10 }),
        'get',
        [base, { warehouseId: 2, page: 1, pageSize: 10 }],
      ],
      [() => movement.detail(kind, 7, 2), 'get', [`${base}/7`, { warehouseId: 2 }]],
      [() => movement.create(kind, body), 'post', [base, body]],
      [() => movement.edit(kind, 7, body), 'patch', [`${base}/7`, body]],
      ...['start', 'cancel', 'confirm'].map((action) => [
        () => movement.action(kind, 7, action, 2),
        'post',
        [`${base}/7/${action}?warehouseId=2`, {}],
      ]),
    ];
    for (const [send, method, args] of cases) {
      const m = mock.method(apiClient, method, async () => ({ data: { id: 7 } }));
      try {
        assert.deepEqual(await send(), { id: 7 });
        assert.deepEqual(m.mock.calls[0].arguments, args);
      } finally {
        m.mock.restore();
      }
    }
  }
  const m = mock.method(apiClient, 'get', async () => ({ data: [] }));
  try {
    assert.deepEqual(await movement.pending(2), []);
    assert.deepEqual(m.mock.calls[0].arguments, [
      '/inbound/putaway/pending-stock',
      { warehouseId: 2 },
    ]);
  } finally {
    m.mock.restore();
  }
});
test('remaining APIs encode scanned codes and preserve payloads without leaking warehouse query into bodies', async () => {
  const cases = [
    [() => masterDataService.lookup('A/B #1'), 'get', ['/master-data/lookup/barcode/A%2FB%20%231']],
    [
      () => masterDataService.convert({ skuId: 3, fromUomId: 4, quantity: 2 }),
      'post',
      ['/master-data/uoms/convert', { skuId: 3, fromUomId: 4, quantity: 2 }],
    ],
    [
      () => inboundService.validateLot({ skuId: 3, lotNo: 'L' }),
      'post',
      ['/inbound/lots/validate', { skuId: 3, lotNo: 'L' }],
    ],
    [() => outboundService.editOrder(7, body), 'patch', ['/outbound/orders/7', body]],
    [
      () => outboundService.cancelOrder(7, 2),
      'post',
      ['/outbound/orders/7/cancel?warehouseId=2', {}],
    ],
    [
      () => outboundService.releaseOne(7, 9, 2),
      'post',
      ['/outbound/orders/7/reservations/9/release?warehouseId=2', {}],
    ],
    [() => outboundService.catchWeight(body), 'post', ['/outbound/catch-weight', body]],
    [
      () => outboundService.getPickTask(8, 2),
      'get',
      ['/outbound/pick-tasks/8', { warehouseId: 2 }],
    ],
    ...['allocations', 'reservations', 'shortages', 'packages'].map((method) => [
      () => outboundService[method](7, 2),
      'get',
      [`/outbound/orders/7/${method}`, { warehouseId: 2 }],
    ]),
    [() => userManagementService.getUser('7'), 'get', ['/users/7']],
    [
      () => userManagementService.updateUser('7', { name: 'Test' }),
      'patch',
      ['/users/7', { name: 'Test' }],
    ],
    [() => userManagementService.lockUser('7'), 'post', ['/users/7/lock', {}]],
    [() => userManagementService.unlockUser('7'), 'post', ['/users/7/unlock', {}]],
    [() => userManagementService.deleteUser('7'), 'delete', ['/users/7']],
    [() => userManagementService.deleteRole('8'), 'delete', ['/roles/8']],
  ];
  for (const [send, method, args] of cases) {
    const m = mock.method(apiClient, method, async () => ({ data: { ok: true } }));
    try {
      assert.deepEqual(await send(), { ok: true });
      assert.deepEqual(m.mock.calls[0].arguments, args);
    } finally {
      m.mock.restore();
    }
  }
});
test('movement validation rejects invalid quantities, duplicate source/destination and terminal actions', () => {
  const draft = { ...body, items: [{ ...line, uomId: undefined }] };
  assert.equal(movementDocumentSchema.parse(draft).items[0].quantity, 1.25);
  for (const patch of [
    { quantity: '0' },
    { quantity: '1.12345' },
    { quantity: 'Infinity' },
    { fromLocationId: '5' },
    { skuId: '1.5' },
  ])
    assert.equal(
      movementDocumentSchema.safeParse({ ...draft, items: [{ ...draft.items[0], ...patch }] })
        .success,
      false
    );
  assert.equal(movementCanAct(MOVEMENT_STATUS.REQUESTED, 'edit'), true);
  assert.equal(movementCanAct(MOVEMENT_STATUS.IN_PROGRESS, 'edit'), false);
  assert.equal(movementCanAct(MOVEMENT_STATUS.IN_PROGRESS, 'confirm'), true);
  for (const status of [MOVEMENT_STATUS.CONFIRMED, MOVEMENT_STATUS.CANCELLED])
    for (const action of ['edit', 'start', 'cancel', 'confirm'])
      assert.equal(movementCanAct(status, action), false);
});
async function editor(kind = 'transfer', permissions = PERMISSION_CODES) {
  session(permissions);
  const mocks = [
    mock.method(masterDataService, 'getSkus', async () => [
      {
        id: 3,
        status: 'ACTIVE',
        isLotTracked: true,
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
          {
            uomId: 7,
            code: 'BOX',
            name: 'Thùng 12kg',
            isBase: false,
            conversionType: 'FIXED',
            factorToBase: 12,
            isActive: true,
          },
        ],
      },
    ]),
    mock.method(warehouseLocationService, 'getLocations', async () => [
      { id: 4, warehouseId: 2, isActive: true, locationType: 'BIN', purpose: 'RECV' },
      { id: 5, warehouseId: 2, isActive: true, locationType: 'BIN', purpose: 'STORAGE' },
    ]),
  ];
  const h = rig(() => useMovementEditor(kind, 2, undefined, () => {}));
  h.render();
  await effects(h);
  let f = h.render();
  f.update(1, line);
  f.setTaskNo('TR-1');
  return { h, mocks };
}
test('movement create sends a real document once and never confirms stock automatically', async () => {
  const { h, mocks } = await editor();
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const create = mock.method(movement, 'create', () => pending),
    confirm = mock.method(movement, 'action', async () => {});
  try {
    const f = h.render();
    const first = f.submit();
    await f.submit();
    assert.equal(create.mock.callCount(), 1);
    assert.equal(confirm.mock.callCount(), 0);
    const request = create.mock.calls[0].arguments;
    assert.equal(request[0], 'transfer');
    assert.equal(request[1].items[0].quantity, 1.25);
    assert.equal(request[1].items[0].lotId, 9);
    assert.equal(request[1].items[0].lotNo, 'LOT-1');
    finish({ id: 7 });
    await first;
  } finally {
    [...mocks, create, confirm].forEach((m) => m.mock.restore());
  }
});
test('movement writes block foreign locations, changed warehouse, missing permission and missing lot', async () => {
  const create = mock.method(movement, 'create', async () => ({ id: 7 }));
  try {
    for (const options of [
      { permissions: [] },
      { patch: { fromLocationId: '99' } },
      { patch: { lotNo: '' } },
      { switch: true },
    ]) {
      const { h, mocks } = await editor('transfer', options.permissions ?? PERMISSION_CODES);
      try {
        let f = h.render();
        if (options.patch) {
          f.update(1, options.patch);
          f = h.render();
        }
        if (options.switch) useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
        await f.submit();
      } finally {
        mocks.forEach((m) => m.mock.restore());
      }
    }
    assert.equal(create.mock.callCount(), 0);
  } finally {
    create.mock.restore();
  }
});
test('putaway rejects STORAGE source and RECV destination before contacting backend', async () => {
  const { h, mocks } = await editor('putaway');
  const create = mock.method(movement, 'create', async () => ({ id: 7 }));
  try {
    let f = h.render();
    f.update(1, { fromLocationId: '5', toLocationId: '4' });
    await h.render().submit();
    assert.equal(create.mock.callCount(), 0);
  } finally {
    [...mocks, create].forEach((m) => m.mock.restore());
  }
});
test('catch weight validates status, WEIGHT UoM and selected line before sending, and blocks duplicate writes', async () => {
  session();
  const order = {
    warehouseId: 2,
    orderNo: 'SO-1',
    status: 'STAGED',
    items: [{ id: 11, skuId: 3, sku: { isCatchWeight: true }, targetQuantity: 2 }],
  };
  let finish;
  const request = mock.method(
    outboundService,
    'catchWeight',
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const h = rig(() =>
    useCatchWeight(
      order,
      useOutboundAction(2, () => {}),
      [{ id: 4, isActive: true, uomType: UOM_TYPE.WEIGHT }]
    )
  );
  try {
    let f = h.render();
    await f.submit();
    assert.equal(request.mock.callCount(), 0);
    f.setLineId('11');
    f.setUomId('4');
    f.setWeight('3.25');
    f = h.render();
    const first = f.submit();
    await f.submit();
    assert.equal(request.mock.callCount(), 1);
    assert.deepEqual(request.mock.calls[0].arguments[0], {
      warehouseId: 2,
      orderNo: 'SO-1',
      lineId: 11,
      skuId: 3,
      theoreticalQuantity: 2,
      actualWeight: 3.25,
      uomId: 4,
      note: undefined,
    });
    finish({ id: 1 });
    await first;
    order.status = 'PICKING';
    await h.render().submit();
    assert.equal(request.mock.callCount(), 1);
    order.status = 'SHIPPED';
    await h.render().submit();
    assert.equal(request.mock.callCount(), 1);
  } finally {
    request.mock.restore();
  }
});
test('user account updates preserve blank password and reject invalid data; permission blocks lock/delete', async () => {
  assert.equal(
    userAccountSchema.safeParse({ name: 'A', email: 'bad', phone: '', password: 'short' }).success,
    false
  );
  const update = mock.method(userManagementService, 'updateUser', async () => ({})),
    get = mock.method(userManagementService, 'getUser', async () => ({
      id: '7',
      fullName: 'Operator',
      email: 'operator@example.com',
      status: 'ACTIVE',
      roles: [
        {
          id: 'receiver-role',
          roleCode: 'RECEIVER',
          roleName: 'Receiver',
          warehouseId: '2',
          warehouseName: 'Kho 2',
          isActive: true,
          expiresAt: null,
        },
      ],
    })),
    lock = mock.method(userManagementService, 'lockUser', async () => ({})),
    remove = mock.method(userManagementService, 'deleteUser', async () => true);
  try {
    session();
    let h = rig(() =>
      useUserAccount(
        '7',
        () => {},
        () => {}
      )
    );
    h.render();
    await effects(h);
    await h
      .render()
      .save({ name: 'Operator', email: 'operator@example.com', phone: '', password: '' });
    assert.equal(update.mock.calls[0].arguments[1].password, undefined);
    session(['USER.READ']);
    h = rig(() =>
      useUserAccount(
        '7',
        () => {},
        () => {}
      )
    );
    await h.render().lock();
    await h.render().remove();
    assert.equal(lock.mock.callCount(), 0);
    assert.equal(remove.mock.callCount(), 0);
  } finally {
    [update, get, lock, remove].forEach((m) => m.mock.restore());
  }
});
test('inbound lot rejection prevents creating a receipt and keeps the draft for correction', async () => {
  session();
  const options = mock.method(inboundService, 'getReceiptOptions', async () => [
      { skuId: 3, isLotTracked: true, isExpiryTracked: true, uoms: [{ id: 4 }] },
    ]),
    validate = mock.method(inboundService, 'validateLot', async () => {
      throw new Error('Hạn dùng phải sau ngày sản xuất');
    }),
    create = mock.method(inboundService, 'createReceipt', async () => ({ id: 7 }));
  try {
    const h = rig(() =>
      useCreateInbound({ warehouseId: '2', onCreated: () => assert.fail('must not create') })
    );
    let f = h.render();
    f.setOpen(true);
    f.changeSupplier('1');
    h.render();
    await effects(h);
    f = h.render();
    f.updateLine(f.lines[0].key, {
      skuId: '3',
      uomId: '4',
      expectedQuantity: '2',
      lotNo: 'L',
      manufacturedAt: '2026-10-07',
      expiryDate: '2026-10-08',
    });
    assert.equal(
      h.render().canSubmit,
      true,
      JSON.stringify({
        lines: h.render().lines,
        options: h.render().options,
        supplier: h.render().supplierId,
      })
    );
    await h.render().submit();
    assert.equal(validate.mock.callCount(), 1, h.render().error);
    assert.equal(create.mock.callCount(), 0);
    assert.match(h.render().error, /Hạn dùng/);
    assert.equal(h.render().lines[0].lotNo, 'L');
  } finally {
    [options, validate, create].forEach((m) => m.mock.restore());
  }
});

test('SKU unit configuration accepts fixed positive factors and rejects duplicated or malformed mappings', () => {
  const input = {
    ...EMPTY_SKU,
    skuCode: 'UOM-TEST',
    name: 'Unit test',
    uomId: '4',
    units: [{ uomId: '7', factorToBase: '12', isActive: true }],
  };
  assert.equal(skuSchema.safeParse(input).success, true);
  for (const factor of ['0', '-1', 'Infinity', 'abc', '0.1234567'])
    assert.equal(
      skuSchema.safeParse({ ...input, units: [{ ...input.units[0], factorToBase: factor }] })
        .success,
      false
    );
  assert.equal(
    skuSchema.safeParse({ ...input, units: [...input.units, ...input.units] }).success,
    false
  );
});

test('outbound sends entered 5 BOX with its UoM rather than pre-converting and double multiplying it', async () => {
  session();
  const sku = {
    id: 3,
    status: 'ACTIVE',
    units: [
      {
        uomId: 4,
        code: 'KG',
        isBase: true,
        conversionType: 'FIXED',
        factorToBase: 1,
        isActive: true,
      },
      {
        uomId: 7,
        code: 'BOX',
        isBase: false,
        conversionType: 'FIXED',
        factorToBase: 12,
        isActive: true,
      },
    ],
  };
  const create = mock.method(outboundService, 'createOrder', async () => ({
    id: 9,
    warehouseId: 2,
  }));
  try {
    const h = rig(() => useOutboundCreate(2, [sku], () => {}));
    let f = h.render();
    f.set('orderNo', 'UOM-TEST');
    f.set('customerName', 'Customer');
    f.set('shippingAddress', 'Address');
    f.setLines([{ key: 1, skuId: '3', quantity: '5', unitPrice: '120', uomId: 7 }]);
    await h.render().submit();
    assert.deepEqual(create.mock.calls[0].arguments[0].items, [
      { skuId: 3, quantity: '5', unitPrice: '120', minimumShelfLifeDays: 2, uomId: 7 },
    ]);
    sku.units[1].isActive = false;
    await h.render().submit();
    assert.equal(create.mock.callCount(), 1);
  } finally {
    create.mock.restore();
  }
});

test('putaway suggestions check the backend-converted 60 base units against capacity, while create sends 5 BOX', async () => {
  const { h, mocks } = await editor('putaway');
  const conversion = mock.method(masterDataService, 'convert', async () => ({
    convertedQuantity: 60,
  }));
  const suggest = mock.method(warehouseWorkflowService, 'suggestPutaway', async () => ({
    recommendedLocations: [{ locationId: 5, availableCapacity: 50, code: 'SMALL' }],
  }));
  const create = mock.method(movement, 'create', async () => ({ id: 11 }));
  try {
    h.render().update(1, { uomId: '7', quantity: '5', toLocationId: '' });
    await h.render().suggest(1);
    assert.equal(conversion.mock.calls[0].arguments[0].quantity, 5);
    assert.equal(conversion.mock.calls[0].arguments[0].fromUomId, 7);
    assert.equal(suggest.mock.calls[0].arguments[0].quantity, 60);
    assert.equal(h.render().lines[0].toLocationId, '');
    h.render().update(1, { toLocationId: '5' });
    await h.render().submit();
    assert.equal(create.mock.calls[0].arguments[1].items[0].quantity, 5);
    assert.equal(create.mock.calls[0].arguments[1].items[0].uomId, 7);
  } finally {
    [...mocks, conversion, suggest, create].forEach((m) => m.mock.restore());
  }
});
