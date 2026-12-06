import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { AxiosError } from 'axios';
import { useAuthStore } from '@/stores/auth.store';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
import { PERMISSION, ROUTES } from '@/constants';
import { canAccessRoute } from '@/features/auth/utils/permissions';
import { apiClient } from '@/lib/api-client';
import { getRequestWarehouseId } from '@/lib/api-warehouse';
import { returnService } from '@/features/returns/services/return.service';
import {
  returnLocations,
  receivePayload,
  returnActionPayload,
  pendingQcQuantity,
  damagedSources,
  canReverseReturn,
} from '@/features/returns/utils/return.utils';
import { receiveReturnSchema, returnQcSchema } from '@/features/returns/schemas/return.schema';
import {
  quantityNumber,
  scaledQuantity,
  quantityString,
} from '@/features/warehouse-workflows/utils/quantity';
import {
  readPendingDocument,
  useDocumentAction,
} from '@/features/warehouse-workflows/hooks/use-document-action';
import { cycleCountService } from '@/features/cycle-counts/services/cycle-count.service';
import {
  countPayload,
  countLocations,
  canReviewCount,
} from '@/features/cycle-counts/utils/cycle-count.utils';
import { useCycleCountAction } from '@/features/cycle-counts/hooks/use-cycle-count-action';
import { ReturnLineEditor } from '@/features/returns/components/return-line-editor';
import { ReturnActionForm } from '@/features/returns/components/return-action-form';
import { ExpirySummary } from '@/features/reports/components/expiry-summary';
import { reportService } from '@/features/reports/services/report.service';
import { ledgerNote } from '@/features/reports/utils/report.utils';
import { parseExpiryRisk } from '@/features/reports/utils/expiry.utils';
import { FilterBar } from '@/components/common/filter-bar';
import { rig } from './helpers/wms-rig.mjs';
const ALL = [
  PERMISSION.OUTBOUND.RETURN,
  PERMISSION.OUTBOUND.READ,
  PERMISSION.REPORT.READ,
  PERMISSION.LOCATION.READ,
  PERMISSION.STOCK.ADJUST,
];
function session(permissions = ALL, userId = '42') {
  useAuthStore.getState().setSession({
    user: {
      id: userId,
      name: 'QA Operator',
      email: 'qa@example.test',
      permissions: [],
      assignments: ['2', '3'].map((id) => ({
        role: 'WH_MANAGER',
        warehouseId: id,
        warehouse: `Kho ${id}`,
        permissions,
      })),
    },
    accessToken: 'test-only',
    refreshToken: 'test-only',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}
const stored = new Map();
window.sessionStorage = {
  getItem: (key) => stored.get(key) ?? null,
  setItem: (key, value) => stored.set(key, value),
  removeItem: (key) => stored.delete(key),
};
const locations = ['STORAGE', 'DAMAGED', 'QC'].map((purpose, index) => ({
  id: index + 8,
  warehouseId: 2,
  code: `BIN-${purpose}`,
  fullPath: `WH/BIN-${purpose}`,
  locationType: 'BIN',
  isActive: true,
  purpose,
}));
function quota() {
  return {
    orderId: '21',
    originalOrderNo: 'SO-21',
    warehouseId: 2,
    legacyUnlinkedCount: 0,
    items: [
      {
        orderLineId: '22',
        skuId: 3,
        skuCode: 'SKU-3',
        lotId: 7,
        lotNo: 'LOT-7',
        shippedQuantity: '1.3',
        returnedQuantity: '1',
        remainingQuantity: '0.3',
      },
      {
        orderLineId: '23',
        skuId: 3,
        skuCode: 'SKU-3',
        lotId: 8,
        lotNo: 'LOT-8',
        shippedQuantity: '2',
        returnedQuantity: '0',
        remainingQuantity: '2',
      },
    ],
  };
}
const draft = { quantity: '0.3', disposition: 'RESTOCK', locationId: '8' };
function receive() {
  return receivePayload(quota(), { '22:7': draft }, locations, 'RET-QA', 'Bao bì lỗi', 'Biên bản');
}
function receipt(patch = {}) {
  return {
    returnNo: 'RET-QA',
    warehouseId: 2,
    originalOrderNo: 'SO-21',
    status: 'QC_PENDING',
    legacyUnlinked: false,
    items: [
      {
        receiptEntryId: '1',
        skuId: 3,
        skuCode: 'SKU-3',
        lotId: 7,
        lotNo: 'LOT-7',
        quantityExact: '1',
        returnedQuantity: 1,
        disposition: 'QC_PENDING',
        targetLocationId: 10,
        targetLocationCode: 'BIN-QC',
        destroyedQuantity: 0,
      },
      {
        receiptEntryId: '2',
        skuId: 3,
        skuCode: 'SKU-3',
        lotId: 8,
        lotNo: 'LOT-8',
        quantityExact: '2.5',
        returnedQuantity: 2.5,
        disposition: 'DAMAGED',
        targetLocationId: 9,
        targetLocationCode: 'BIN-DAMAGED',
        destroyedQuantity: 0.2,
      },
    ],
    inspectionEvents: [
      {
        ledgerId: '10',
        movementType: 'RETURN_QC_OUT',
        quantity: '-0.1',
        metadata: { event: 'QC', receiptEntryId: '1' },
      },
      {
        ledgerId: '11',
        locationId: '9',
        movementType: 'RETURN_QC_IN',
        quantity: '0.1',
        metadata: { event: 'QC', receiptEntryId: '1', disposition: 'DAMAGED' },
      },
      {
        ledgerId: '12',
        movementType: 'RETURN_DESTROY_OUT',
        quantity: '-0.0001',
        metadata: { event: 'DESTROY', stockEntryId: '11' },
      },
      {
        ledgerId: '13',
        movementType: 'RETURN_DESTROY_OUT',
        quantity: '-0.2',
        metadata: { event: 'DESTROY', stockEntryId: '2' },
      },
    ],
    ...patch,
  };
}
function count(patch = {}) {
  return {
    id: '55',
    warehouseId: '2',
    createdBy: '41',
    status: 'IN_PROGRESS',
    adjustment: null,
    items: [
      {
        id: '101',
        skuCode: 'SKU-3',
        lotNo: 'LOT-7',
        locationCode: 'BIN-A',
        systemQuantity: 0.3,
        countedQuantity: null,
      },
      {
        id: '102',
        skuCode: 'SKU-3',
        lotNo: 'LOT-8',
        locationCode: 'BIN-B',
        systemQuantity: 3,
        countedQuantity: null,
      },
    ],
    ...patch,
  };
}

test('decimal comparisons retain four-place accuracy and reject zero, negative, excess precision and unsafe numeric round trips', () => {
  assert.equal(quantityString(scaledQuantity('0.3') - scaledQuantity('0.1')), '0.2');
  assert.equal(quantityString(scaledQuantity('-0.0001', true)), '-0.0001');
  for (const value of ['0', '-1', '0.00001', 'NaN', '1e2', '99999999999999.9999'])
    assert.throws(() => quantityNumber(value));
  assert.equal(quantityNumber('0', true), 0);
  assert.equal(quantityNumber('0.0001'), 0.0001);
});
test('return quota is enforced per original line and lot, with correct purpose, active BIN and warehouse', () => {
  assert.deepEqual(receive().items, [
    {
      orderLineId: '22',
      skuId: 3,
      lotId: 7,
      returnedQuantity: 0.3,
      disposition: 'RESTOCK',
      targetLocationId: 8,
    },
  ]);
  assert.throws(
    () =>
      receivePayload(
        quota(),
        { '22:7': { ...draft, quantity: '0.3001' } },
        locations,
        'R',
        'Lý do',
        ''
      ),
    /vượt/
  );
  assert.throws(
    () =>
      receivePayload(
        quota(),
        { '22:7': { ...draft, locationId: '9' } },
        locations,
        'R',
        'Lý do',
        ''
      ),
    /ô kệ/
  );
  assert.throws(
    () =>
      receivePayload(
        { ...quota(), legacyUnlinkedCount: 1 },
        { '22:7': draft },
        locations,
        'R',
        'Lý do',
        ''
      ),
    /đối soát/
  );
  assert.equal(
    receivePayload(quota(), { '23:8': { ...draft, quantity: '2' } }, locations, 'R', 'Lý do', '')
      .items[0].orderLineId,
    '23'
  );
  assert.deepEqual(
    returnLocations(
      [
        ...locations,
        { ...locations[0], id: 88, warehouseId: 3 },
        { ...locations[0], id: 89, isActive: false },
        { ...locations[0], id: 90, locationType: 'ZONE' },
      ],
      2,
      'RESTOCK'
    ).map((l) => l.id),
    [8]
  );
});
test('return schemas validate stored retry payloads, precision and required original document identifiers', () => {
  assert.equal(receiveReturnSchema.safeParse({ ...receive(), returnNo: '' }).success, false);
  assert.equal(
    receiveReturnSchema.safeParse({
      ...receive(),
      items: [{ ...receive().items[0], returnedQuantity: 0.00001 }],
    }).success,
    false
  );
  assert.equal(
    returnQcSchema.safeParse({
      warehouseId: 2,
      operationNo: 'QC-QA',
      items: [
        { receiptEntryId: '1', quantity: 0.1, disposition: 'QC_PENDING', targetLocationId: 10 },
      ],
    }).success,
    false
  );
});
test('partial QC and destruction derive exact remaining quantity from their own ledger sources', () => {
  const r = receipt();
  assert.equal(pendingQcQuantity(r, '1'), '0.9');
  assert.equal(pendingQcQuantity(r, '2'), '0');
  assert.deepEqual(
    damagedSources(r).map((s) => [s.id, s.remaining]),
    [
      ['2', '2.3'],
      ['11', '0.0999'],
    ]
  );
  const qc = returnActionPayload(
    r,
    'qc',
    { 1: { quantity: '0.9', disposition: 'DAMAGED', locationId: '9' } },
    locations,
    'QC-QA',
    '',
    ''
  );
  assert.equal(qc.items[0].receiptEntryId, '1');
  assert.equal(qc.items[0].targetLocationId, 9);
  const destroy = returnActionPayload(
    r,
    'destroy',
    { 11: { quantity: '0.0999' } },
    [],
    'D-QA',
    'Hàng hỏng',
    ''
  );
  assert.deepEqual(destroy.items, [{ stockEntryId: '11', quantity: 0.0999 }]);
  assert.throws(
    () =>
      returnActionPayload(r, 'destroy', { 11: { quantity: '0.1' } }, [], 'D-QA', 'Hàng hỏng', ''),
    /vượt/
  );
  assert.throws(
    () =>
      returnActionPayload(
        r,
        'qc',
        { 1: { quantity: '0.9001', disposition: 'RESTOCK', locationId: '8' } },
        locations,
        'Q',
        '',
        ''
      ),
    /vượt/
  );
});
test('legacy receipts and already reversed/processed receipts cannot be reversed, QC processed or destroyed', () => {
  assert.equal(canReverseReturn(receipt()), false);
  const clean = receipt({ inspectionEvents: [] });
  assert.equal(canReverseReturn(clean), true);
  assert.equal(
    returnActionPayload(clean, 'reverse', {}, [], 'REV', 'Nhận nhầm', '').warehouseId,
    2
  );
  for (const r of [receipt({ legacyUnlinked: true }), receipt({ status: 'REVERSED' })]) {
    assert.equal(canReverseReturn(r), false);
    assert.deepEqual(damagedSources(r), []);
    assert.throws(() => returnActionPayload(r, 'reverse', {}, [], 'R', 'Sai', ''));
  }
});
test('return service uses grouped RETURN report list, quota and encoded document actions in the requested warehouse', async () => {
  const calls = [];
  const get = mock.method(apiClient, 'get', async (...args) => {
    calls.push(['GET', ...args]);
    return { data: { ok: true } };
  });
  const post = mock.method(apiClient, 'post', async (...args) => {
    calls.push(['POST', ...args]);
    return { data: { ok: true } };
  });
  try {
    await returnService.list({
      warehouseId: 2,
      page: 2,
      limit: 10,
      fromDate: '2026-10-07',
      skuId: 3,
    });
    await returnService.quota(21, 2);
    await returnService.detail('RET/A', 2);
    await returnService.receive(receive());
    for (const kind of ['qc', 'destroy', 'reverse'])
      await returnService.action('RET/A', kind, { warehouseId: 2, operationNo: 'OP' });
    assert.equal(calls[0][1], '/reports/stock-ledger');
    assert.equal(calls[0][2].transactionType, 'RETURN');
    assert.equal(calls[0][2].page, 2);
    assert.equal(calls[1][1], '/outbound/orders/21/returnable-items');
    assert.equal(calls[2][1], '/outbound/returns/RET%2FA');
    assert.equal(calls[3][2].originalOrderNo, 'SO-21');
    assert.equal(calls.at(-1)[1], '/outbound/returns/RET%2FA/reverse');
  } finally {
    get.mock.restore();
    post.mock.restore();
  }
});
test('unknown return result retries identical snapshot and identifier after rerender and reopening, then clears storage on replay success', async () => {
  stored.clear();
  session();
  let requests = [];
  let saves = 0;
  const first = rig(() =>
    useDocumentAction(2, 'receive-return', receiveReturnSchema.parse, () => {
      saves++;
    })
  );
  const send = async (body) => {
    requests.push(body);
    if (requests.length === 1) throw new AxiosError('Network Error');
    return {};
  };
  assert.equal(
    await first.render().submit(PERMISSION.OUTBOUND.RETURN, 'Đã lưu', receive, send),
    'unknown'
  );
  assert.equal(saves, 0);
  assert.equal(first.render().pending.returnNo, 'RET-QA');
  const reopened = rig(() =>
    useDocumentAction(2, 'receive-return', receiveReturnSchema.parse, () => {
      saves++;
    })
  );
  assert.equal(
    await reopened.render().submit(
      PERMISSION.OUTBOUND.RETURN,
      'Đã lưu',
      () => {
        throw new Error('Must not rebuild payload');
      },
      send
    ),
    'saved'
  );
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(saves, 1);
  assert.equal(stored.size, 0);
});
test('rapid duplicate return submits are blocked and a known validation rejection allows an edited request', async () => {
  stored.clear();
  session();
  const r = rig(() => useDocumentAction(2, 'receive-return', receiveReturnSchema.parse, () => {}));
  let resolve;
  let calls = 0;
  const send = () => {
    calls++;
    return new Promise((done) => {
      resolve = done;
    });
  };
  const h = r.render();
  const first = h.submit(PERMISSION.OUTBOUND.RETURN, 'Saved', receive, send);
  assert.equal(await h.submit(PERMISSION.OUTBOUND.RETURN, 'Saved', receive, send), 'blocked');
  resolve({});
  await first;
  assert.equal(calls, 1);
  const error = new AxiosError('Validation', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 400,
    data: { message: 'Vượt số lượng' },
  });
  assert.equal(
    await r.render().submit(PERMISSION.OUTBOUND.RETURN, 'Saved', receive, async () => {
      throw error;
    }),
    'rejected'
  );
  assert.equal(r.render().pending, undefined);
  let sent;
  await r.render().submit(
    PERMISSION.OUTBOUND.RETURN,
    'Saved',
    () => ({ ...receive(), returnNo: 'RET-CORRECTED' }),
    async (body) => {
      sent = body;
    }
  );
  assert.equal(sent.returnNo, 'RET-CORRECTED');
});
test('pending returns survive stale handlers but never cross warehouse, user or permission boundaries', async () => {
  stored.clear();
  session();
  const r = rig(() => useDocumentAction(2, 'receive-return', receiveReturnSchema.parse, () => {}));
  await r.render().submit(PERMISSION.OUTBOUND.RETURN, 'Saved', receive, async () => {
    throw new AxiosError('Network');
  });
  const h = r.render();
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
  let sent = 0;
  assert.equal(
    await h.submit(PERMISSION.OUTBOUND.RETURN, 'Saved', receive, async () => {
      sent++;
    }),
    'blocked'
  );
  assert.equal(sent, 0);
  assert.equal(stored.size, 1);
  assert.equal(
    rig(() => useDocumentAction(3, 'receive-return', receiveReturnSchema.parse, () => {})).render()
      .pending,
    undefined
  );
  session(ALL, '99');
  assert.equal(
    rig(() => useDocumentAction(2, 'receive-return', receiveReturnSchema.parse, () => {})).render()
      .pending,
    undefined
  );
  session([]);
  assert.equal(
    await rig(() => useDocumentAction(2, 'receive-return', receiveReturnSchema.parse, () => {}))
      .render()
      .submit(PERMISSION.OUTBOUND.RETURN, 'Saved', receive, async () => {
        sent++;
      }),
    'blocked'
  );
  assert.equal(sent, 0);
});
test('malformed storage and mismatched warehouse retry snapshots are not restored', () => {
  stored.clear();
  session();
  stored.set('broken', '{');
  assert.equal(readPendingDocument('broken', receiveReturnSchema.parse), undefined);
  stored.set('wms:pending:42:2:receive-return', JSON.stringify({ ...receive(), warehouseId: 3 }));
  assert.equal(
    rig(() => useDocumentAction(2, 'receive-return', receiveReturnSchema.parse, () => {})).render()
      .pending,
    undefined
  );
});
test('cycle submission sends every snapshot line exactly once including zero, with no invented count defaults', () => {
  assert.deepEqual(countPayload(count(), { 101: '0', 102: '3.0001' }), {
    warehouseId: '2',
    items: [
      { itemId: '101', countedQuantity: 0 },
      { itemId: '102', countedQuantity: 3.0001 },
    ],
  });
  assert.throws(() => countPayload(count(), { 101: '0' }), /kể cả bằng 0/);
  assert.throws(() => countPayload(count(), { 101: '0', 102: '-1' }));
  assert.throws(() => countPayload(count({ status: 'COMPLETED' }), {}));
  assert.deepEqual(countPayload(count({ items: [] }), {}).items, []);
  assert.deepEqual(
    countLocations(
      [
        ...locations,
        { ...locations[0], id: 80, locationType: 'ZONE' },
        { ...locations[0], id: 81, locationType: 'AISLE' },
        { ...locations[0], id: 82, warehouseId: 3 },
      ],
      2
    ).map((l) => l.id),
    [8, 9, 10, 80]
  );
});
test('cycle approval rejects self review and requires a pending adjustment', () => {
  const c = count({ status: 'PENDING_APPROVAL', adjustment: { status: 'PENDING' } });
  assert.equal(canReviewCount(c, '41'), false);
  assert.equal(canReviewCount(c, '42'), true);
  assert.equal(canReviewCount({ ...c, adjustment: { status: 'APPROVED' } }, '42'), false);
  assert.equal(canReviewCount(count(), '42'), false);
});
test('cycle service sends string identifiers and explicit warehouse query for approval/rejection', async () => {
  session();
  const calls = [];
  const get = mock.method(apiClient, 'get', async (...args) => {
    calls.push(['GET', ...args]);
    return { data: { id: '55' } };
  });
  const post = mock.method(apiClient, 'post', async (...args) => {
    calls.push(['POST', ...args]);
    return { data: { id: '55' } };
  });
  try {
    await cycleCountService.list({
      warehouseId: '2',
      status: 'PENDING_APPROVAL',
      page: 1,
      limit: 10,
    });
    await cycleCountService.detail('55', '2');
    await cycleCountService.start({ warehouseId: '2', locationId: '8' });
    await cycleCountService.submit('55', countPayload(count(), { 101: '0', 102: '3' }));
    await cycleCountService.action('55', 'approve', '2');
    await cycleCountService.action('55', 'reject', '2');
    await cycleCountService.action('55', 'cancel', '2');
    assert.equal(calls[0][2].status, 'PENDING_APPROVAL');
    assert.equal(calls[4][1], '/cycle-counts/55/approve?warehouseId=2');
    assert.deepEqual(calls[4][2], {});
    assert.equal(calls[5][1], '/cycle-counts/55/reject?warehouseId=2');
    assert.deepEqual(calls[6][2], { warehouseId: '2' });
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    assert.equal(
      getRequestWarehouseId({ url: calls[4][1], data: calls[4][2] }, useAuthStore.getState()),
      '2'
    );
  } finally {
    get.mock.restore();
    post.mock.restore();
  }
});
test('uncertain cycle mutation requires server refresh and is not automatically retried', async () => {
  session();
  let calls = 0;
  const m = mock.method(cycleCountService, 'submit', async () => {
    calls++;
    throw new AxiosError('Network');
  });
  try {
    const r = rig(() => useCycleCountAction(count(), () => {}));
    let h = r.render();
    h.setValues({ 101: '0', 102: '3' });
    h.setKind('submit');
    await r.render().submit();
    assert.equal(r.render().uncertain, true);
    await r.render().submit();
    assert.equal(calls, 1);
  } finally {
    m.mock.restore();
  }
});
test('cycle handlers block self approval and stale warehouse actions even if invoked directly', async () => {
  session();
  let calls = 0;
  const m = mock.method(cycleCountService, 'action', async () => {
    calls++;
    return {};
  });
  try {
    const r = rig(() =>
      useCycleCountAction(
        count({ createdBy: '42', status: 'PENDING_APPROVAL', adjustment: { status: 'PENDING' } }),
        () => {}
      )
    );
    r.render().setKind('approve');
    await r.render().submit();
    assert.equal(calls, 0);
    const other = rig(() =>
      useCycleCountAction(
        count({ status: 'PENDING_APPROVAL', adjustment: { status: 'PENDING' } }),
        () => {}
      )
    );
    other.render().setKind('approve');
    const h = other.render();
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    await h.submit();
    assert.equal(calls, 0);
  } finally {
    m.mock.restore();
  }
});
test('expiry filters pass to the backend unchanged and reject unsupported/array URL values', async () => {
  assert.equal(parseExpiryRisk('EXPIRED'), 'EXPIRED');
  assert.equal(parseExpiryRisk(['EXPIRED']), 'ALL');
  assert.equal(parseExpiryRisk('bad'), 'ALL');
  const m = mock.method(apiClient, 'get', async (url, params) => {
    assert.equal(url, '/reports/inventory-visual');
    assert.equal(params.expiryRisk, 'EXPIRING_3_DAYS');
    return { data: { summary: { expiring3DaysCount: 7 } } };
  });
  try {
    assert.equal(
      (
        await reportService.inventory({
          warehouseId: 2,
          page: 1,
          limit: 1,
          expiryRisk: 'EXPIRING_3_DAYS',
        })
      ).summary.expiring3DaysCount,
      7
    );
  } finally {
    m.mock.restore();
  }
});
test('return quantity editors expose exact max and selectable locations, QC never offers pending classification', () => {
  const html = renderToStaticMarkup(
    createElement(ReturnLineEditor, {
      label: 'SKU-3 / LOT-7',
      max: '0.3',
      value: draft,
      onChange() {},
      locations,
      warehouseId: 2,
      qc: true,
    })
  );
  assert.match(html, /max="0.3"/);
  assert.match(html, /step="0.0001"/);
  assert.match(html, /BIN-STORAGE/);
  assert.doesNotMatch(html, /Chờ QC|BIN-DAMAGED|BIN-QC/);
});
test('return destinations keep damaged and QC stock separate from saleable storage', () => {
  assert.deepEqual(
    returnLocations(locations, 2, 'DAMAGED').map((l) => l.id),
    [9]
  );
  assert.deepEqual(
    returnLocations(locations, 2, 'QC_PENDING').map((l) => l.id),
    [10]
  );
  assert.deepEqual(returnLocations([locations[0]], 2, 'DAMAGED'), []);
  assert.deepEqual(returnLocations([locations[0]], 2, 'QC_PENDING'), []);
  const html = renderToStaticMarkup(
    createElement(ReturnLineEditor, {
      label: 'SKU-3 / LOT-7',
      max: '2',
      value: { ...draft, disposition: 'QC_PENDING', locationId: '10' },
      onChange() {},
      locations,
      warehouseId: 2,
    })
  );
  assert.match(html, /Chờ kiểm tra chất lượng \(QC\)/);
  assert.match(html, /chưa phân bổ để xuất/);
  assert.match(html, /BIN-QC/);
  assert.doesNotMatch(html, /BIN-STORAGE|BIN-DAMAGED/);
});
test('return destination empty state identifies missing purpose and offers catalog reload', () => {
  const html = renderToStaticMarkup(
    createElement(ReturnLineEditor, {
      label: 'SKU-3',
      max: '2',
      value: { ...draft, disposition: 'DAMAGED' },
      onChange() {},
      locations: [locations[0]],
      warehouseId: 2,
      onReloadLocations() {},
    })
  );
  assert.match(html, /Kho chưa có ô hàng lỗi phù hợp/);
  assert.match(html, /Danh mục → Vị trí kho/);
  assert.match(html, /Tải lại danh sách ô kệ/);
  assert.match(html, /<select[^>]+disabled=""/);
  assert.doesNotMatch(html, /BIN-STORAGE/);
});
test('return destinations do not misreport loading or failed catalogs as missing configuration', () => {
  for (const state of [
    { locationsLoading: true, expected: /Đang tải ô kệ/ },
    { locationsError: 'Không thể tải dữ liệu', expected: /Chưa tải được ô kệ/ },
  ]) {
    const html = renderToStaticMarkup(
      createElement(ReturnLineEditor, {
        label: 'SKU-3',
        max: '2',
        value: draft,
        onChange() {},
        locations: [],
        warehouseId: 2,
        ...state,
      })
    );
    assert.match(html, state.expected);
    assert.match(html, /<select[^>]+disabled=""/);
    assert.doesNotMatch(html, /Kho chưa có ô/);
  }
});
test('expiry cards use authoritative distinct lot counts including today, filters without search do not offer a fake search box', () => {
  const html = renderToStaticMarkup(
    createElement(ExpirySummary, {
      summary: { expiring3DaysCount: 2, expiring7DaysCount: 3, expiredCount: 4 },
    })
  );
  for (const phrase of ['0–3 ngày', '4–7 ngày', 'Đã hết hạn', 'hôm nay', 'không cộng lặp'])
    assert.ok(html.includes(phrase));
  const filters = renderToStaticMarkup(
    createElement(FilterBar, {
      hideSearch: true,
      query: '',
      onQueryChange() {},
      placeholder: 'Unused',
      resultCount: 0,
    })
  );
  assert.doesNotMatch(filters, /type="text"|placeholder="Unused"/);
});
test('unknown return action remains retryable after backend reports it already processed or reversed', () => {
  stored.clear();
  session();
  stored.set(
    'wms:pending:42:2:return:RET-QA:reverse',
    JSON.stringify({ warehouseId: 2, operationNo: 'REV-QA', reason: 'Nhận nhầm' })
  );
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_sub, get) => get());
  let html;
  try {
    html = renderToStaticMarkup(
      createElement(
        WmsSessionProvider,
        null,
        createElement(ReturnActionForm, {
          receipt: receipt({ status: 'REVERSED' }),
          kind: 'reverse',
          onSaved() {},
        })
      )
    );
  } finally {
    snapshot.mock.restore();
  }
  assert.match(html, /REV-QA/);
  assert.match(html, /<button(?![^>]*\sdisabled=)[^>]*type="submit"[^>]*>Gửi lại cùng thao tác/);
});
test('new routes follow assigned modules but mutations still require their specific permission codes', () => {
  session([PERMISSION.REPORT.READ]);
  assert.equal(canAccessRoute(new Set([PERMISSION.REPORT.READ]), ROUTES.RETURNS), true);
  assert.equal(
    canAccessRoute(
      new Set(useAuthStore.getState().user.assignments[0].permissions),
      ROUTES.CYCLE_COUNTS
    ),
    false
  );
  session([PERMISSION.STOCK.ADJUST]);
  assert.equal(
    canAccessRoute(
      new Set(useAuthStore.getState().user.assignments[0].permissions),
      ROUTES.CYCLE_COUNTS
    ),
    true
  );
});

test('stock ledger displays receipt guidance rather than internal return metadata, preserving ordinary notes', () => {
  const entry = {
    movementType: { code: 'RETURN_QC_IN' },
    note: '{"kind":"WMS_RETURN","fingerprint":"internal"}',
  };
  assert.equal(ledgerNote(entry), 'Xem biên bản trong mục Trả hàng & QC.');
  assert.equal(
    ledgerNote({ ...entry, movementType: { code: 'ADJUST_IN' }, note: 'Kiểm kê' }),
    'Kiểm kê'
  );
});
