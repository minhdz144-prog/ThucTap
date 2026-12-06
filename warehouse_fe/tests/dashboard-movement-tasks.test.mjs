import './storage.mjs';
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { rig } from './helpers/wms-rig.mjs';
import { useAuthStore } from '@/stores/auth.store';
import { useConfirmDialogStore } from '@/stores/confirm-dialog.store';
import { dashboardService } from '@/features/dashboard/services/dashboard.service';
import { movementDashboardTasks } from '@/features/dashboard/utils/dashboard-tasks';
import { useDashboardPage } from '@/features/dashboard/hooks/use-dashboard-page';
import { movementDocumentService } from '@/features/warehouse-workflows/services/movement-document.service';
import { useMovementDocumentActions } from '@/features/warehouse-workflows/hooks/use-movement-document-actions';
import { TASK_STATUS, ROUTES } from '@/constants';

const document = (status = 'REQUESTED', id = 10, warehouseId = 2) => ({
  id,
  warehouseId,
  taskNo: 'PA-REAL',
  status,
  receiptId: null,
  note: null,
  createdAt: '2026-10-08T10:00:00Z',
  items: [
    {
      id: 1,
      skuId: 3,
      fromLocationId: 4,
      toLocationId: 5,
      quantity: 10,
      requestedQuantity: 10,
      sku: { skuCode: 'SKU-3', name: 'Cà rốt Đà Lạt' },
      lot: { lotNo: 'LOT-081026' },
      fromLocation: { code: 'RECV-01', fullPath: 'WH01/ZONE-A/AISLE-A/RACK-A/RECV-01' },
      toLocation: { code: 'A02-R02-B02', fullPath: 'WH01/ZONE-B/AISLE-B/RACK-B/A02-R02-B02' },
    },
  ],
});
function session(permissions = ['PUTAWAY.CONFIRM'], warehouse = '2') {
  useAuthStore.getState().setSession({
    user: {
      id: 'operator',
      name: 'Operator',
      email: 'operator@example.com',
      permissions: [],
      assignments: [2, 3].map((id) => ({
        role: 'WH_MANAGER',
        warehouseId: String(id),
        warehouse: `Kho ${id}`,
        permissions,
      })),
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey(`warehouse:${warehouse}`);
}

test('dashboard loads one bounded movement page in the selected warehouse, including all-warehouse scope', async () => {
  const calls = [];
  const list = mock.method(movementDocumentService, 'list', async (kind, query) => {
    calls.push([kind, query]);
    return { items: [document('REQUESTED', query.page)], pagination: { totalPages: 3 } };
  });
  try {
    assert.equal((await dashboardService.getMovementOverview('putaway', 2)).items.length, 1);
    assert.deepEqual(
      calls.map(([, query]) => [query.warehouseId, query.page]),
      [[2, 1]]
    );
    calls.length = 0;
    await dashboardService.getMovementOverview('transfer');
    assert.equal(
      calls.every(([kind, query]) => kind === 'transfer' && query.warehouseId === undefined),
      true
    );
  } finally {
    list.mock.restore();
  }
});

test('real movement statuses populate pending, working and completed groups; cancelled tasks are excluded', () => {
  const tasks = movementDashboardTasks(
    'putaway',
    ['REQUESTED', 'IN_PROGRESS', 'CONFIRMED', 'CANCELLED', 'UNKNOWN'].map((s, i) => document(s, i)),
    [{ id: '2', name: 'Kho 2' }]
  );
  assert.deepEqual(
    tasks.map((t) => t.status),
    [TASK_STATUS.PENDING, TASK_STATUS.IN_PROGRESS, TASK_STATUS.COMPLETED]
  );
  assert.equal(tasks[0].code, 'PA-REAL');
  assert.equal(tasks[0].route, ROUTES.PUTAWAY);
  assert.match(tasks[0].detail, /Kho 2/);
  const transfer = movementDashboardTasks('transfer', [document('CONFIRMED')], [])[0];
  assert.equal(transfer.route, ROUTES.TRANSFER);
  assert.notEqual(tasks[0].key, transfer.key);
});

test('dashboard task loading does not require inventory permission; tabs and counts use real statuses', async () => {
  session();
  const reads = [];
  const movement = mock.method(
    dashboardService,
    'getMovementOverview',
    async (kind, warehouseId) => {
      reads.push([kind, warehouseId]);
      return {
        items: ['REQUESTED', 'IN_PROGRESS', 'CONFIRMED'].map((s, i) => document(s, i)),
        stats: { REQUESTED: 51 },
      };
    }
  );
  const inventory = mock.method(dashboardService, 'getInventoryOverview', async () => {
    throw new Error('No inventory permission');
  });
  try {
    const h = rig(useDashboardPage);
    h.render();
    await Promise.all(h.effects().map((effect) => effect()));
    await new Promise((resolve) => setImmediate(resolve));
    let dashboard = h.render();
    assert.equal(dashboard.pendingCount, 51);
    assert.equal(inventory.mock.callCount(), 0);
    assert.deepEqual(reads, [['putaway', 2]]);
    assert.deepEqual(
      dashboard.tabs.map((tab) => tab.count),
      [3, 1, 1, 1]
    );
    dashboard.setTab(TASK_STATUS.COMPLETED);
    dashboard = h.render();
    assert.equal(dashboard.visibleTasks[0].status, TASK_STATUS.COMPLETED);
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    dashboard = h.render();
    assert.equal(dashboard.allowedTasks.length, 0);
    assert.equal(dashboard.tasksLoading, true);
  } finally {
    movement.mock.restore();
    inventory.mock.restore();
  }
});

test('confirmation waits for a modal decision, uses saved IDs once and refreshes after success', async () => {
  session();
  const calls = [];
  let refreshes = 0;
  const request = mock.method(movementDocumentService, 'action', async (...args) => {
    calls.push(args);
  });
  try {
    const h = rig(() =>
      useMovementDocumentActions('putaway', 2, document(), () => {
        refreshes++;
      })
    );
    let action = h.render();
    const cancelled = action.act('confirm');
    assert.equal(calls.length, 0);
    const dialog = useConfirmDialogStore.getState().confirmation;
    assert.match(dialog.message, /PA-REAL/);
    dialog.decide(false);
    await cancelled;
    assert.equal(calls.length, 0);
    action = h.render();
    const saved = action.act('confirm');
    await action.act('confirm');
    useConfirmDialogStore.getState().confirmation.decide(true);
    await saved;
    assert.deepEqual(calls, [['putaway', 10, 'confirm', 2]]);
    assert.equal(refreshes, 1);
  } finally {
    request.mock.restore();
    useConfirmDialogStore.getState().confirmation?.decide(false);
  }
});

test('completed, cancelled, foreign-warehouse and unauthorized documents cannot be confirmed', async () => {
  const request = mock.method(movementDocumentService, 'action', async () => {});
  try {
    for (const [permissions, doc] of [
      [[], document()],
      [['PUTAWAY.CONFIRM'], document('CONFIRMED')],
      [['PUTAWAY.CONFIRM'], document('CANCELLED')],
      [['PUTAWAY.CONFIRM'], document('REQUESTED', 10, 3)],
    ]) {
      session(permissions);
      const h = rig(() => useMovementDocumentActions('putaway', 2, doc, () => {}));
      await h.render().act('confirm');
      assert.equal(useConfirmDialogStore.getState().confirmation, null);
    }
    session();
    const h = rig(() => useMovementDocumentActions('putaway', 2, document(), () => {}));
    const pending = h.render().act('confirm');
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    await pending;
    assert.equal(request.mock.callCount(), 0);
  } finally {
    request.mock.restore();
    useConfirmDialogStore.getState().confirmation?.decide(false);
  }
});

test('putaway detail restores the confirm button only for actionable documents', async () => {
  const { MovementDocumentDetail } =
    await import('@/features/warehouse-workflows/components/movement-document-detail');
  const { WorkflowFeedback } = await import('@/components/common/workflow-feedback');
  function elements(tree) {
    if (!tree || typeof tree !== 'object') return [];
    if (Array.isArray(tree)) return tree.flatMap(elements);
    return [tree, ...elements(tree.props?.children)];
  }
  let status = 'REQUESTED';
  const detail = mock.method(movementDocumentService, 'detail', async () => document(status));
  try {
    for (status of ['REQUESTED', 'IN_PROGRESS', 'CONFIRMED', 'CANCELLED']) {
      session();
      const h = rig(() =>
        MovementDocumentDetail({
          kind: 'putaway',
          warehouseId: 2,
          id: 10,
          onClose() {},
          onSaved() {},
        })
      );
      const tree = h.render();
      elements(tree)
        .find((element) => element.type === WorkflowFeedback)
        .props.onRetry();
      await new Promise((resolve) => setImmediate(resolve));
      const content = elements(h.render());
      const button = content.find((element) => element.props?.children === 'Xác nhận chuyển tồn');
      assert.equal(Boolean(button), ['REQUESTED', 'IN_PROGRESS'].includes(status), status);
      assert.equal(
        content.some((element) => element.props?.children === 'Sửa phiếu'),
        false
      );
    }
  } finally {
    detail.mock.restore();
  }
});

test('putaway detail shortens long task codes and renders wrapped location breadcrumbs', async () => {
  const { LocationBreadcrumb, truncateMovementCode } =
    await import('@/features/warehouse-workflows/components/movement-document-detail');
  assert.equal(truncateMovementCode('PA-a0ae70f2-d36d-4850-a80c-076a33a15358'), 'PA-a0ae...15358');
  assert.equal(truncateMovementCode('PA-REAL'), 'PA-REAL');
  const html = renderToStaticMarkup(
    createElement(LocationBreadcrumb, { path: 'WH01/ZONE-A/AISLE-A/RACK-A/RECV-01' })
  );
  for (const segment of ['WH01', 'ZONE-A', 'AISLE-A', 'RACK-A', 'RECV-01'])
    assert.match(html, new RegExp(`>${segment}</span>`));
  assert.match(html, /flex-wrap/);
  assert.match(html, /title="WH01\/ZONE-A\/AISLE-A\/RACK-A\/RECV-01"/);
});

test('a movement list failure reports an error and keeps tasks from the other permitted module', async () => {
  session(['PUTAWAY.CONFIRM', 'TRANSFER.CREATE']);
  const movement = mock.method(dashboardService, 'getMovementOverview', async (kind) => {
    if (kind === 'putaway') throw new Error('Putaway unavailable');
    return { items: [document('IN_PROGRESS')], stats: { IN_PROGRESS: 1 } };
  });
  try {
    const h = rig(useDashboardPage);
    h.render();
    await Promise.all(h.effects().map((effect) => effect()));
    await new Promise((resolve) => setImmediate(resolve));
    const dashboard = h.render();
    assert.match(dashboard.tasksError, /Putaway unavailable/);
    assert.equal(dashboard.allowedTasks.length, 1);
    assert.equal(dashboard.allowedTasks[0].kind, 'TR');
    assert.equal(dashboard.tasksLoading, false);
  } finally {
    movement.mock.restore();
  }
});
