import './storage.mjs';
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { useAuthStore } from '@/stores/auth.store';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
import { useReceiptActions } from '@/features/inbound/hooks/use-receipt-actions';
import { inboundService } from '@/features/inbound/services/inbound.service';
import { toast } from 'sonner';
import { useConfirmDialogStore } from '@/stores/confirm-dialog.store';

function actions(permissions, onUpdated) {
  useAuthStore.getState().setSession({
    user: {
      id: 'receiver',
      name: 'Receiver',
      email: 'receiver@example.com',
      permissions: [],
      assignments: [{ role: 'RECEIVER', warehouseId: '2', warehouse: 'Kho 2', permissions }],
    },
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  let result;
  function Probe() {
    result = useReceiptActions(onUpdated);
    return null;
  }
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, getSnapshot) =>
    getSnapshot()
  );
  const state = mock.method(reactHooks, 'useState', (initial) => [initial, () => {}]);
  try {
    renderToStaticMarkup(createElement(WmsSessionProvider, null, createElement(Probe)));
  } finally {
    snapshot.mock.restore();
    state.mock.restore();
  }
  return result;
}

const receipt = { id: 8, receiptNo: 'GRN-8', status: 'DRAFT', warehouse: { id: 2 }, items: [] };

test('receipt handlers enforce permission, DRAFT status, warehouse and cancelled confirmation', async () => {
  let requests = 0;
  const confirm = mock.method(inboundService, 'confirmReceipt', async () => {
    requests++;
  });
  const cancel = mock.method(inboundService, 'cancelReceipt', async () => {
    requests++;
  });
  toast.dismiss();
  try {
    let handlers = actions([], async () => {});
    await handlers.confirmReceipt(receipt);
    await handlers.cancelReceipt(receipt);
    handlers = actions(['INBOUND.CREATE', 'INBOUND.RECEIVE'], async () => {});
    await handlers.confirmReceipt({ ...receipt, status: 'CONFIRMED' });
    await handlers.cancelReceipt({ ...receipt, status: 'CANCELLED' });
    await handlers.confirmReceipt({ ...receipt, warehouse: { id: 3 } });
    assert.equal(toast.getToasts().length, 0);
    const waiting = handlers.confirmReceipt(receipt);
    const prompt = useConfirmDialogStore.getState().confirmation;
    assert.ok(prompt);
    assert.equal(requests, 0);
    prompt.decide(false);
    await waiting;
    assert.equal(requests, 0);
  } finally {
    confirm.mock.restore();
    cancel.mock.restore();
    useConfirmDialogStore.getState().confirmation?.decide(false);
    toast.dismiss();
  }
});

test('cancel sends the saved warehouse once, refreshes after success and prevents concurrent actions', async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const calls = [];
  const cancel = mock.method(inboundService, 'cancelReceipt', async (payload) => {
    calls.push(payload);
    await pending;
  });
  const confirm = mock.method(inboundService, 'confirmReceipt', async () => {
    throw new Error('Must not run concurrently');
  });
  const success = mock.method(toast, 'success', () => 'test-toast');
  let refreshes = 0;
  toast.dismiss();
  try {
    const handlers = actions(['INBOUND.CREATE', 'INBOUND.RECEIVE'], async () => {
      refreshes++;
    });
    const first = handlers.cancelReceipt(receipt);
    await handlers.cancelReceipt(receipt);
    await handlers.confirmReceipt(receipt);
    assert.equal(calls.length, 0);
    assert.ok(useConfirmDialogStore.getState().confirmation);
    assert.equal(toast.getToasts().length, 0);
    useConfirmDialogStore.getState().confirmation.decide(true);
    await Promise.resolve();
    await handlers.confirmReceipt(receipt);
    finish();
    await first;
    assert.deepEqual(calls, [{ receiptId: 8, warehouseId: 2 }]);
    assert.equal(refreshes, 1);
    assert.equal(success.mock.callCount(), 1);
    assert.equal(confirm.mock.callCount(), 0);
  } finally {
    cancel.mock.restore();
    confirm.mock.restore();
    success.mock.restore();
    useConfirmDialogStore.getState().confirmation?.decide(false);
    toast.dismiss();
  }
});

test('failed receipt actions keep the draft and report the error without a success notice', async () => {
  const confirm = mock.method(inboundService, 'confirmReceipt', async () => {
    throw new Error('Phiếu đã được xử lý');
  });
  const failed = mock.method(toast, 'error', () => 'test-toast');
  const success = mock.method(toast, 'success', () => 'test-toast');
  let refreshes = 0;
  toast.dismiss();
  try {
    const handlers = actions(['INBOUND.RECEIVE'], async () => {
      refreshes++;
    });
    const waiting = handlers.confirmReceipt(receipt);
    useConfirmDialogStore.getState().confirmation.decide(true);
    await waiting;
    assert.equal(refreshes, 0);
    assert.equal(success.mock.callCount(), 0);
    assert.equal(failed.mock.calls[0].arguments[0], 'Phiếu đã được xử lý');
  } finally {
    confirm.mock.restore();
    failed.mock.restore();
    success.mock.restore();
    useConfirmDialogStore.getState().confirmation?.decide(false);
    toast.dismiss();
  }
});

for (const changeContext of [
  () => useAuthStore.getState().setWorkingWarehouseKey('warehouse:3'),
  () => useAuthStore.getState().clearSession(),
])
  test('receipt confirmation is discarded when its warehouse or account changes while waiting', async () => {
    toast.dismiss();
    const request = mock.method(inboundService, 'confirmReceipt', async () => {});
    try {
      const handlers = actions(['INBOUND.RECEIVE'], async () => {});
      const waiting = handlers.confirmReceipt(receipt);
      const prompt = useConfirmDialogStore.getState().confirmation;
      changeContext();
      prompt.decide(true);
      await waiting;
      assert.equal(request.mock.callCount(), 0);
      assert.equal(useConfirmDialogStore.getState().confirmation, null);
    } finally {
      request.mock.restore();
      toast.dismiss();
    }
  });
