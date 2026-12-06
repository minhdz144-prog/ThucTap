import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { PERMISSION } from '@/constants';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/button';
import { useAuthStore } from '@/stores/auth.store';
import { inboundService } from '@/features/inbound/services/inbound.service';
import { ReceiptDetailButton } from '@/features/inbound/components/receipt-detail-button';
import { ReceiptDetailDialog } from '@/features/inbound/components/receipt-detail-dialog';
import { ReceiptDetailContent } from '@/features/inbound/components/receipt-detail-content';
import { ReceiptDetailPage } from '@/features/inbound/components/receipt-detail-page';
import { rig } from './helpers/wms-rig.mjs';

const receipt = {
  id: 8,
  receiptNo: 'GRN-8',
  status: 'DRAFT',
  supplier: { id: 3, code: 'SUP-3', name: 'Nông trại Đà Lạt' },
  warehouse: { id: 2, code: 'WH02', name: 'Kho 2' },
  note: null,
  createdAt: '2026-10-08T06:00:00.000Z',
  confirmedAt: null,
  items: [
    {
      id: 11,
      skuId: 4,
      skuCode: 'SKU-4',
      skuName: 'Cà chua',
      uomId: 1,
      uomCode: 'KG',
      expectedQuantity: 10,
      receivedQuantity: null,
      lotNo: 'LOT-4',
      manufacturedAt: '2026-10-01',
      expiryDate: '2026-10-20',
      note: null,
    },
  ],
};

function session() {
  useAuthStore.getState().setSession({
    user: {
      id: 'reader',
      name: 'Reader',
      email: 'reader@example.com',
      assignments: [
        {
          role: 'ADMIN',
          warehouseId: '2',
          warehouse: 'Kho 2',
          permissions: [PERMISSION.INBOUND.CREATE],
        },
      ],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setAvailableWarehouses([{ id: '2', name: 'Kho 2' }]);
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}

function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return undefined;
  if (Array.isArray(tree)) return tree.map((item) => find(item, predicate)).find(Boolean);
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}

async function effects(state) {
  state.effects().forEach((effect) => effect());
  await new Promise((resolve) => setImmediate(resolve));
}

test('receipt view is an icon button that opens a modal without navigation or an eager request', () => {
  session();
  const request = mock.method(inboundService, 'getReceipt', async () => receipt);
  try {
    const state = rig(() => ReceiptDetailButton({ receipt }));
    let tree = state.render();
    const button = find(tree, (element) => element.type === IconButton);
    assert.match(button.props['aria-label'], /Xem chi tiết phiếu GRN-8/);
    assert.equal(
      find(tree, (element) => element.props?.href),
      undefined
    );
    assert.equal(
      find(tree, (element) => element.type === ReceiptDetailDialog),
      undefined
    );
    assert.equal(request.mock.callCount(), 0);

    button.props.onClick();
    tree = state.render();
    const dialog = find(tree, (element) => element.type === ReceiptDetailDialog);
    assert.deepEqual(
      {
        receiptId: dialog.props.receiptId,
        initialWarehouseId: dialog.props.initialWarehouseId,
        receiptNo: dialog.props.receiptNo,
      },
      { receiptId: 8, initialWarehouseId: 2, receiptNo: 'GRN-8' }
    );
    dialog.props.onClose();
    assert.equal(
      find(state.render(), (element) => element.type === ReceiptDetailDialog),
      undefined
    );
  } finally {
    request.mock.restore();
  }
});

test('receipt modal loads backend detail and reuses the same content component as the detail page', async () => {
  session();
  const request = mock.method(inboundService, 'getReceipt', async () => receipt);
  let closed = false;
  try {
    const modal = rig(
      () =>
        ReceiptDetailDialog({
          receiptId: 8,
          initialWarehouseId: 2,
          receiptNo: 'GRN-8',
          onClose: () => {
            closed = true;
          },
        }),
      true,
      true
    );
    modal.render();
    await effects(modal);
    const modalTree = modal.render();
    assert.equal(
      find(modalTree, (element) => element.type === ReceiptDetailContent).props.receipt,
      receipt
    );
    assert.deepEqual(request.mock.calls[0].arguments, [8, 2]);
    find(modalTree, (element) => element.type === Dialog).props.onOpenChange(false);
    assert.equal(closed, true);

    const page = rig(() => ReceiptDetailPage({ receiptId: 8, initialWarehouseId: 2 }), true, true);
    page.render();
    await effects(page);
    assert.equal(
      find(page.render(), (element) => element.type === ReceiptDetailContent).props.receipt,
      receipt
    );
  } finally {
    request.mock.restore();
  }
});
