import './storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { rig } from './helpers/wms-rig.mjs';
import { useAuthStore } from '@/stores/auth.store';
import { useWmsSession } from '@/features/auth/context/session-context';
import { sessionRoleDisplay } from '@/features/auth/utils/role-display';
import {
  normalizeReturnLine,
  normalizeReturnDrafts,
  returnLineView,
} from '@/features/returns/utils/return-line-view';
import { countVarianceView } from '@/features/cycle-counts/utils/count-variance-view';
import { outboundProgressSteps } from '@/features/outbound/utils/outbound-progress';
import { useOutboundNavigation } from '@/features/outbound/hooks/use-outbound-navigation';
import { availableInUnit, quantityInBase } from '@/features/master-data/utils/unit-quantities';
import {
  availabilityHints,
  availabilityQueries,
} from '@/features/outbound/utils/availability-view';
import { useReturnAction } from '@/features/returns/hooks/use-return-action';
import { returnActionView } from '@/features/returns/utils/return-action-view';
import { returnService } from '@/features/returns/services/return.service';
import { useConfirmDialogStore } from '@/stores/confirm-dialog.store';
import { useCatchWeight } from '@/features/outbound/hooks/use-catch-weight';
import { movementDocumentService } from '@/features/warehouse-workflows/services/movement-document.service';
import { ACTION_OUTCOME } from '@/constants';
import { apiClient } from '@/lib/api-client';
import { useOutboundPacking } from '@/features/outbound/hooks/use-outbound-packing';
import { outboundService } from '@/features/outbound/services/outbound.service';

const pendingStorage = new Map();
window.sessionStorage = {
  getItem: (key) => pendingStorage.get(key) ?? null,
  setItem: (key, value) => pendingStorage.set(key, value),
  removeItem: (key) => pendingStorage.delete(key),
};

function session(
  role = 'DEMO_PICKER',
  permissions = ['OUTBOUND.READ', 'OUTBOUND.PICK', 'OUTBOUND.RETURN', 'LOCATION.READ']
) {
  useAuthStore.getState().setSession({
    user: {
      id: '42',
      name: 'QA',
      email: 'qa@example.test',
      assignments: [{ role, warehouseId: '2', warehouse: 'Kho 2', permissions }],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}
const location = (id, purpose = 'QC', warehouseId = 2) => ({
  id,
  warehouseId,
  locationType: 'BIN',
  purpose,
  isActive: true,
  code: `BIN-${id}`,
});

test('demo display labels are scoped and never grant a missing permission', () => {
  for (const role of [
    'DEMO_PICKER',
    'DEMO_MANAGER',
    'DEMO_QC',
    'DEMO_SHIPPING',
    'DEMO_OUTBOUND',
    'DEMO_INBOUND',
    'DEMO_COUNTER',
    'DEMO_AUDITOR',
  ]) {
    session(role, ['OUTBOUND.READ']);
    const state = rig(() => useWmsSession()).render();
    assert.notEqual(state.user.roleLabel, 'Chỉ xem');
    assert.equal(state.can('OUTBOUND.PICK'), false);
    assert.equal(state.can('OPERATION.APPROVE'), false);
  }
  assert.equal(sessionRoleDisplay([{ role: 'CUSTOM', permissions: [] }]).label, 'Vai trò: CUSTOM');
  assert.equal(
    sessionRoleDisplay([
      { role: 'ADMIN', permissions: [] },
      { role: 'DEMO_QC', permissions: [] },
    ]).label,
    'Quản trị hệ thống'
  );
});

test('return destinations default only one valid bin and never alter a pending payload', () => {
  const draft = { quantity: '5', disposition: 'QC_PENDING', locationId: '' };
  assert.equal(
    normalizeReturnLine(draft, [location(1), location(2, 'STORAGE'), location(3, 'QC', 3)], 2)
      .locationId,
    '1'
  );
  assert.equal(normalizeReturnLine(draft, [location(1), location(2)], 2).locationId, '');
  assert.equal(normalizeReturnLine({ ...draft, quantity: '' }, [location(1)], 2).locationId, '');
  assert.equal(
    normalizeReturnLine(
      { ...draft, disposition: 'RESTOCK', locationId: '1' },
      [location(1), location(2, 'STORAGE')],
      2
    ).locationId,
    '2'
  );
  const values = { line: draft };
  assert.equal(normalizeReturnDrafts(values, [location(1)], 2, true), values);
  assert.equal(
    returnLineView(draft, '4', [location(1)], 2, false, undefined, false, false).error,
    'Số lượng vượt lượng còn được xử lý.'
  );
  assert.equal(
    returnLineView({ ...draft, quantity: '' }, '4', [], 2, false, undefined, false, false).required,
    false
  );
});

test('step selection is independent of actual progress and navigation performs no mutation', () => {
  const rows = outboundProgressSteps('RESERVED', 'packing');
  assert.equal(rows[1].active, true);
  assert.equal(rows[2].selected, true);
  assert.equal(rows[2].active, false);
  assert.equal(outboundProgressSteps('STAGED', 'allocation')[2].active, true);
  const changes = [];
  let busy = false;
  const h = rig(
    () =>
      useOutboundNavigation(
        {
          order: { status: 'STAGED' },
          actions: { busy },
          bodyRef: { current: null },
          resource: { reload() {} },
        },
        undefined,
        (tab) => changes.push(tab)
      ),
    false
  );
  assert.equal(h.render().activeTab, 'packing');
  h.render().selectTab('allocation');
  assert.equal(h.render().activeTab, 'allocation');
  busy = true;
  h.render().selectTab('picking');
  assert.equal(h.render().activeTab, 'allocation');
  assert.deepEqual(changes, ['allocation']);
});

test('generated package codes remain stable after unknown results and block stale duplicate handlers', async () => {
  session();
  const allocation = {
    id: 11,
    inventoryId: 21,
    quantity: '5',
    pickedQuantity: '5',
    packedQuantity: '0',
    status: 'PICKED',
  };
  const order = {
    id: 1,
    orderNo: 'SO-QA',
    warehouseId: 2,
    status: 'STAGED',
    items: [{ id: 4, sku: { isCatchWeight: false }, allocations: [allocation] }],
    packages: [],
  };
  let outcome = ACTION_OUTCOME.UNKNOWN;
  const actions = {
    busy: false,
    validationError(error) {
      throw error;
    },
    async run(_permission, _label, send) {
      await send();
      return outcome;
    },
  };
  const sends = mock.method(outboundService, 'pack', async () => ({}));
  const h = rig(() => useOutboundPacking(order, actions), true, false, true);
  try {
    const code = h.render().packageNo;
    h.render().setValues({ 11: '1' });
    const stale = h.render().createPackage;
    await stale();
    assert.equal(h.render().packageNo, code);
    assert.equal(h.render().uncertain, true);
    const reopened = rig(() => useOutboundPacking(order, actions), true, false, true);
    assert.equal(reopened.render().packageNo, code);
    assert.equal(reopened.render().uncertain, true);
    await reopened.render().createPackage();
    assert.equal(sends.mock.calls.length, 1);
    await stale();
    assert.equal(sends.mock.calls.length, 1);
    order.packages.push({
      packageNo: code,
      status: 'DRAFT',
      items: [{ allocationId: 11, quantity: '1' }],
    });
    h.render().recoverPackage();
    assert.notEqual(h.render().packageNo, code);
    assert.equal(h.render().uncertain, false);
    outcome = ACTION_OUTCOME.SAVED;
    h.render().setValues({ 11: '1' });
    const second = h.render().packageNo;
    await h.render().createPackage();
    assert.notEqual(h.render().packageNo, second);
  } finally {
    sends.mock.restore();
  }
});

test('weight defaults target a missing line and do not guess among multiple weight units', () => {
  const order = {
    items: [
      { id: 1, targetQuantity: 5, actualQuantity: 5, sku: { isCatchWeight: true } },
      { id: 2, targetQuantity: 7, actualQuantity: null, sku: { isCatchWeight: true } },
    ],
  };
  const single = rig(() => useCatchWeight(order, {}, [{ id: 9 }]), false).render();
  assert.equal(single.lineId, '2');
  assert.equal(single.uomId, '9');
  assert.equal(
    rig(() => useCatchWeight(order, {}, [{ id: 9 }, { id: 10 }]), false).render().uomId,
    ''
  );
});

test('decimal unit hints round availability down and compare repeated SKU demand in base units', () => {
  assert.equal(availableInUnit('1', '3'), '0.3333');
  assert.equal(quantityInBase('0.0001', '0.5'), '0.0001');
  const sku = {
    id: 3,
    units: [
      {
        uomId: 1,
        code: 'KG',
        isBase: true,
        isActive: true,
        conversionType: 'FIXED',
        factorToBase: 1,
      },
      { uomId: 2, code: 'BOX', isActive: true, conversionType: 'FIXED', factorToBase: 12 },
    ],
  };
  const lines = [
    { key: 1, skuId: '3', quantity: '5', uomId: 2 },
    { key: 2, skuId: '3', quantity: '50', uomId: 1 },
  ];
  assert.equal(availabilityQueries(2, lines, '').length, 1);
  const data = { '3:2': { data: { availableBase: '100', baseUom: 'KG' } } };
  const hints = availabilityHints(lines, [sku], data, true, false);
  assert.match(hints[1].text, /8,3333 BOX/);
  assert.match(hints[1].warning, /110 KG/);
  assert.match(availabilityHints(lines, [sku], {}, false, false)[1].text, /Cần quyền/);
  assert.match(
    availabilityHints(
      lines,
      [sku],
      { '3:2': { data: { availableBase: null, deliveryDateRequired: true } } },
      true,
      false
    )[1].text,
    /ngày giao/
  );
});

test('count variance and QC summary preserve decimal arithmetic and partially processed quantities', () => {
  assert.match(countVarianceView('0.1', '0.3').text, /-0.2 · Thiếu/);
  assert.equal(countVarianceView('5', '3').text, '+2 · Dư');
  assert.equal(countVarianceView('3', '3').text, '0 · Khớp');
  const receipt = {
    status: 'QC_PENDING',
    legacyUnlinked: false,
    items: [{ receiptEntryId: '1', quantityExact: '5', disposition: 'QC_PENDING' }],
    inspectionEvents: [
      { movementType: 'RETURN_QC_OUT', quantity: '-3', metadata: { receiptEntryId: '1' } },
      {
        movementType: 'RETURN_QC_IN',
        quantity: '3',
        metadata: { receiptEntryId: '1', disposition: 'RESTOCK' },
      },
    ],
  };
  const view = returnActionView(receipt, 'qc', {});
  assert.equal(view.qcRows[0].remaining, '2');
  assert.equal(view.qcRows[0].restocked, '3');
});

test('destruction confirmation snapshots the exact request; cancelling sends nothing', async () => {
  session();
  const receipt = {
    returnNo: 'RET-1',
    warehouseId: 2,
    status: 'RECEIVED',
    legacyUnlinked: false,
    items: [
      {
        receiptEntryId: '7',
        skuCode: 'TOMATO',
        lotNo: 'LOT-1',
        targetLocationId: 8,
        quantityExact: '2',
        disposition: 'DAMAGED',
      },
    ],
    inspectionEvents: [],
  };
  const calls = [];
  const service = mock.method(returnService, 'action', async (...args) => {
    calls.push(args);
    return {};
  });
  const h = rig(() => useReturnAction(receipt, 'destroy', () => {}));
  try {
    h.render().setValues({ 7: { quantity: '1', disposition: 'DAMAGED', locationId: '' } });
    h.render().setReason('Hỏng');
    h.render().setConfirmed(true);
    const cancelled = h.render().submit();
    assert.match(
      useConfirmDialogStore.getState().confirmation.description,
      /TOMATO.*LOT-1.*Ô 8: 1/
    );
    useConfirmDialogStore.getState().confirmation.decide(false);
    await cancelled;
    assert.equal(calls.length, 0);
    const accepted = h.render().submit();
    h.render().setValues({ 7: { quantity: '2', disposition: 'DAMAGED', locationId: '' } });
    useConfirmDialogStore.getState().confirmation.decide(true);
    await accepted;
    assert.equal(calls.length, 1);
    assert.equal(calls[0][2].items[0].quantity, 1);
  } finally {
    service.mock.restore();
    useConfirmDialogStore.getState().confirmation?.decide(false);
  }
});

test('receipt putaway reads pass the receipt filter while generic pending reads remain compatible', async () => {
  const calls = [];
  const request = mock.method(apiClient, 'get', async (...args) => {
    calls.push(args);
    return { data: [] };
  });
  try {
    await movementDocumentService.pending(2, 6);
    await movementDocumentService.pending(2);
    assert.deepEqual(calls[0][1], { warehouseId: 2, receiptId: 6 });
    assert.deepEqual(calls[1][1], { warehouseId: 2 });
  } finally {
    request.mock.restore();
  }
});
