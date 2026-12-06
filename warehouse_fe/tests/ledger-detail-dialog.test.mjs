import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { PERMISSION } from '@/constants';
import { useAuthStore } from '@/stores/auth.store';
import { IconButton } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
  LedgerDetailButton,
  LedgerDetailDialog,
} from '@/features/ledger/components/ledger-detail-button';
import { LedgerTable } from '@/features/ledger/components/ledger-table';
import { reportService } from '@/features/reports/services/report.service';
import { rig } from './helpers/wms-rig.mjs';

const row = {
  inventoryId: 9,
  warehouseId: 2,
  warehouseName: 'Kho 2',
  sku: { id: 3, skuCode: 'SKU-3', name: 'Cà chua' },
  location: { id: 4, code: 'BIN-4', fullPath: 'WH2/BIN-4' },
  lot: { id: 5, lotNo: 'LOT-5', expiryDate: '2026-10-20' },
  qtyOnHand: 120,
  qtyReserved: 20,
  qtyAvailable: 100,
};
function session(permissions = [PERMISSION.REPORT.READ]) {
  useAuthStore.getState().setSession({
    user: {
      id: 'reader',
      name: 'Reader',
      email: 'reader@example.com',
      assignments: ['2', '3'].map((id) => ({
        role: 'VIEWER',
        warehouseId: id,
        warehouse: `Kho ${id}`,
        permissions,
      })),
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}
const report = {
  entries: [{ id: 11 }],
  summary: {},
  pagination: { total: 25, page: 1, limit: 10, totalPages: 3 },
};
function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return undefined;
  if (Array.isArray(tree)) return tree.map((item) => find(item, predicate)).find(Boolean);
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}
async function effects(state) {
  state.effects().forEach((effect) => effect());
  await new Promise((resolve) => setImmediate(resolve));
}

test('view action is an icon button opening an in-place modal without a link or an eager report request', () => {
  session();
  const request = mock.method(reportService, 'ledger', async () => report);
  try {
    const state = rig(() => LedgerDetailButton({ row }));
    let tree = state.render();
    const button = find(tree, (element) => element.type === IconButton);
    assert.match(button.props['aria-label'], /Xem thẻ kho SKU-3/);
    assert.equal(button.props.disabled, false);
    assert.equal(
      find(tree, (element) => element.props?.href),
      undefined
    );
    assert.equal(
      find(tree, (element) => element.type === LedgerDetailDialog),
      undefined
    );
    assert.equal(request.mock.callCount(), 0);
    button.props.onClick();
    tree = state.render();
    const dialog = find(tree, (element) => element.type === LedgerDetailDialog);
    assert.equal(dialog.props.row, row);
    dialog.props.onClose();
    assert.equal(
      find(state.render(), (element) => element.type === LedgerDetailDialog),
      undefined
    );
  } finally {
    request.mock.restore();
  }
});

test('modal fetches the chosen warehouse/SKU/bin/lot and paginates without losing its scope', async () => {
  session();
  const queries = [];
  const request = mock.method(reportService, 'ledger', async (query) => {
    queries.push(query);
    return report;
  });
  let closed = false;
  try {
    const state = rig(() =>
      LedgerDetailDialog({
        row,
        onClose: () => {
          closed = true;
        },
      })
    );
    state.render();
    await effects(state);
    let tree = state.render();
    let table = find(tree, (element) => element.type === LedgerTable);
    assert.equal(table.props.entries, report.entries);
    const scope = { warehouseId: 2, skuId: 3, locationId: 4, lotId: 5 };
    assert.deepEqual(queries[0], { ...scope, page: 1, limit: 10 });
    table.props.pagination.onPageChange(2);
    state.render();
    await effects(state);
    tree = state.render();
    table = find(tree, (element) => element.type === LedgerTable);
    assert.deepEqual(queries.at(-1), { ...scope, page: 2, limit: 10 });
    table.props.pagination.onPageSizeChange(20);
    state.render();
    await effects(state);
    assert.deepEqual(queries.at(-1), { ...scope, page: 1, limit: 20 });
    find(state.render(), (element) => element.type === Dialog).props.onOpenChange(false);
    assert.equal(closed, true);
  } finally {
    request.mock.restore();
  }
});

test('permission or warehouse changes hide the modal and discard data from the previous scope', async () => {
  session();
  const request = mock.method(reportService, 'ledger', async () => report);
  try {
    const state = rig(() => LedgerDetailDialog({ row, onClose() {} }));
    state.render();
    await effects(state);
    assert.equal(
      find(state.render(), (element) => element.type === LedgerTable).props.entries.length,
      1
    );
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    let tree = state.render();
    assert.equal(find(tree, (element) => element.type === Dialog).props.open, false);
    assert.deepEqual(find(tree, (element) => element.type === LedgerTable).props.entries, []);
    await effects(state);
    assert.equal(request.mock.callCount(), 1);
    session([]);
    tree = state.render();
    assert.equal(find(tree, (element) => element.type === Dialog).props.open, false);
    const button = rig(() => LedgerDetailButton({ row })).render();
    assert.equal(find(button, (element) => element.type === IconButton).props.disabled, true);
    await effects(state);
    assert.equal(request.mock.callCount(), 1);
  } finally {
    request.mock.restore();
  }
});
