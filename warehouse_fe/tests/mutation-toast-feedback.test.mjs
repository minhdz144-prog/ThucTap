import './storage.mjs';
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { toast } from 'sonner';
import { useConfirmDialogStore } from '@/stores/confirm-dialog.store';
import { PERMISSION } from '@/constants';
import { useAuthStore } from '@/stores/auth.store';
import { rig } from './helpers/wms-rig.mjs';
import { useOpeningStock } from '@/features/inbound/hooks/use-opening-stock';
import { inboundService } from '@/features/inbound/services/inbound.service';
import { useSuppliersPage } from '@/features/suppliers/hooks/use-suppliers-page';
import { useSupplierForm } from '@/features/suppliers/hooks/use-suppliers-forms';
import { supplierService } from '@/features/suppliers/services/supplier.service';
import { useRoleAssignmentForm } from '@/features/users/hooks/use-users-forms';
import { userManagementService } from '@/features/users/services/user-management.service';

function session(permissions) {
  useAuthStore.getState().setSession({
    user: {
      id: 'manager',
      name: 'Manager',
      email: 'manager@example.com',
      assignments: [{ role: 'WH_MANAGER', warehouseId: '2', warehouse: 'Kho 2', permissions }],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  toast.dismiss();
}
function decide(confirmed) {
  const prompt = useConfirmDialogStore.getState().confirmation;
  assert.ok(prompt);
  prompt.decide(confirmed);
}

test('opening stock import waits for approval, cancellation sends nothing and success is announced', async () => {
  session([PERMISSION.STOCK.ADJUST]);
  const request = mock.method(inboundService, 'importOpeningStock', async () => ({
    totalItemsImported: 1,
    batchCode: 'OPEN-TEST',
  }));
  const success = mock.method(toast, 'success', () => 'success');
  try {
    const state = rig(() => useOpeningStock());
    let form = state.render();
    form.setWarehouseId('2');
    form.setBatchCode(' OPEN-TEST ');
    const item = { skuId: 1, locationId: 4, quantity: 2 };
    form.setPreview({ canImport: true, totalRows: 1, rows: [{ item }] });
    form = state.render();
    let waiting = form.handleImport();
    assert.equal(request.mock.callCount(), 0);
    decide(false);
    await waiting;
    assert.equal(request.mock.callCount(), 0);
    assert.ok(state.render().preview);
    waiting = state.render().handleImport();
    decide(true);
    await waiting;
    assert.deepEqual(request.mock.calls[0].arguments[0], {
      warehouseId: 2,
      batchCode: 'OPEN-TEST',
      items: [item],
    });
    assert.equal(success.mock.callCount(), 1);
    assert.equal(state.render().preview, null);
  } finally {
    request.mock.restore();
    success.mock.restore();
    useConfirmDialogStore.getState().confirmation?.decide(false);
    toast.dismiss();
  }
});

test('supplier and price deactivation wait for modal confirmation and report an API failure', async () => {
  session([PERMISSION.SUPPLIER.UPDATE]);
  const deactivate = mock.method(supplierService, 'deactivateSupplier', async () => {});
  const deactivatePrice = mock.method(supplierService, 'deactivateSkuSupplier', async () => {
    throw new Error('Không thể vô hiệu hóa giá.');
  });
  const success = mock.method(toast, 'success', () => 'success');
  const failure = mock.method(toast, 'error', () => 'failure');
  try {
    const state = rig(() => useSuppliersPage());
    const page = state.render();
    let waiting = page.deactivateSupplier({ id: 1, name: 'Supplier' });
    assert.equal(deactivate.mock.callCount(), 0);
    decide(true);
    await waiting;
    assert.equal(deactivate.mock.callCount(), 1);
    assert.equal(success.mock.callCount(), 1);
    waiting = page.deactivatePrice({ id: 3, skuId: 1, supplierId: 1 });
    decide(false);
    await waiting;
    assert.equal(deactivatePrice.mock.callCount(), 0);
    waiting = page.deactivatePrice({ id: 3, skuId: 1, supplierId: 1 });
    decide(true);
    await waiting;
    assert.equal(deactivatePrice.mock.callCount(), 1);
    assert.equal(success.mock.callCount(), 1);
    assert.equal(failure.mock.calls[0].arguments[0], 'Không thể vô hiệu hóa giá.');
  } finally {
    [deactivate, deactivatePrice, success, failure].forEach((item) => item.mock.restore());
    useConfirmDialogStore.getState().confirmation?.decide(false);
    toast.dismiss();
  }
});

test('role revocation executes once after approval and emits a success toast', async () => {
  session([PERMISSION.USER.UPDATE]);
  const target = {
    id: 'target',
    fullName: 'Receiver',
    roles: [
      { id: 'assigned', roleCode: 'RECEIVER', warehouseId: '2', isActive: true, expiresAt: null },
    ],
  };
  const request = mock.method(userManagementService, 'revokeRole', async () => {});
  const success = mock.method(toast, 'success', () => 'success');
  try {
    const state = rig(() =>
      useRoleAssignmentForm({ user: target, roles: [], onOpenChange() {}, onSaved() {} })
    );
    const form = state.render();
    const waiting = form.revoke('assigned');
    assert.equal(request.mock.callCount(), 0);
    await form.revoke('assigned');
    decide(true);
    await waiting;
    assert.deepEqual(request.mock.calls[0].arguments, ['target', 'assigned']);
    assert.equal(request.mock.callCount(), 1);
    assert.equal(success.mock.callCount(), 1);
  } finally {
    request.mock.restore();
    success.mock.restore();
    useConfirmDialogStore.getState().confirmation?.decide(false);
    toast.dismiss();
  }
});

test('supplier creation emits success before closing; a failed create keeps the form and emits an error', async () => {
  session([PERMISSION.SUPPLIER.CREATE]);
  let fail = false;
  const request = mock.method(supplierService, 'createSupplier', async () => {
    if (fail) throw new Error('Lỗi tạo nhà cung cấp.');
  });
  const events = [];
  const success = mock.method(toast, 'success', () => {
    events.push('success');
    return 'success';
  });
  const failure = mock.method(toast, 'error', () => 'failure');
  try {
    const state = rig(() =>
      useSupplierForm({
        open: true,
        supplier: null,
        onOpenChange: () => events.push('close'),
        onSaved: () => events.push('saved'),
      })
    );
    const form = state.render();
    form.update('code', 'SUP-TEST');
    form.update('name', 'Supplier Test');
    await state.render().submit();
    assert.deepEqual(events, ['success', 'close', 'saved']);
    fail = true;
    await state.render().submit();
    assert.equal(success.mock.callCount(), 1);
    assert.equal(failure.mock.calls[0].arguments[0], 'Lỗi tạo nhà cung cấp.');
    assert.deepEqual(events, ['success', 'close', 'saved']);
    assert.equal(state.render().form.name, 'Supplier Test');
  } finally {
    [request, success, failure].forEach((item) => item.mock.restore());
    useConfirmDialogStore.getState().confirmation?.decide(false);
    toast.dismiss();
  }
});
