import { QueryClientProvider } from '@tanstack/react-query';
import { getQueryClient } from '@/lib/query-client';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime.js';
import {
  SearchParamsContext,
  PathnameContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime.js';
import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { outboundService } from '@/features/outbound/services/outbound.service';
import { OutboundPage } from '@/features/outbound/components/outbound-page';
import { CreateDialog } from '@/features/outbound/components/outbound-workflow-dialog';
import { useOutboundCreate } from '@/features/outbound/hooks/use-outbound-create';
import { useOutboundAction } from '@/features/outbound/hooks/use-outbound-action';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { rig } from './helpers/wms-rig.mjs';

function session(key = 'all', permissions = ['OUTBOUND.READ', 'OUTBOUND.CREATE', 'SKU.READ']) {
  useAuthStore.getState().setSession({
    user: {
      id: 'context-user',
      name: 'Operator',
      email: 'operator@example.com',
      permissions: [],
      assignments: [{ role: 'ADMIN', warehouseId: null, warehouse: null, permissions }],
    },
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
  });
  useAuthStore.getState().setAvailableWarehouses([
    { id: '2', name: 'Kho A' },
    { id: '3', name: 'Kho B' },
  ]);
  useAuthStore.getState().setWorkingWarehouseKey(key);
}
function pageHtml() {
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, get) => get());
  try {
    return renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: getQueryClient() },
        createElement(
          AppRouterContext.Provider,
          { value: { push() {}, replace() {} } },
          createElement(
            PathnameContext.Provider,
            { value: '/admin/outbound' },
            createElement(
              SearchParamsContext.Provider,
              { value: new URLSearchParams() },
              createElement(WmsSessionProvider, null, createElement(OutboundPage))
            )
          )
        )
      )
    );
  } finally {
    snapshot.mock.restore();
  }
}
function fillDraft(h) {
  let f = h.render();
  for (const [key, value] of Object.entries({
    orderNo: 'SO-NEW',
    customerName: 'Customer',
    shippingAddress: 'Address',
  }))
    f.set(key, value);
  f.setLines([{ key: 1, skuId: '8', quantity: '2.5', unitPrice: '0' }]);
  return h.render();
}

test('all and single scopes render page, CTA and dynamic subtitle without asking for warehouse again', () => {
  session();
  let html = pageHtml();
  assert.match(html, /Quản lý và theo dõi các đơn xuất hàng trên tất cả kho/);
  assert.match(html, /Tạo đơn xuất/);
  assert.match(html, /Danh sách xuất kho/);
  assert.doesNotMatch(html, /Chọn một kho/);
  session('warehouse:2');
  html = pageHtml();
  assert.match(html, /Quản lý và theo dõi các đơn xuất hàng tại Kho A/);
  assert.doesNotMatch(html, /Chọn một kho/);
  session('all', []);
  html = pageHtml();
  assert.match(html, /Bạn chưa có quyền xem/);
  assert.doesNotMatch(html, /Tạo đơn xuất/);
});

test('aggregate list requests omit warehouse; single filters and pagination remain explicit', async () => {
  const calls = [];
  const get = mock.method(apiClient, 'get', async (...args) => {
    calls.push(args);
    return { data: {} };
  });
  try {
    for (const warehouseId of [undefined, 2, 3, undefined]) {
      const query = {
        ...(warehouseId ? { warehouseId } : {}),
        page: 2,
        pageSize: 10,
        search: 'SO',
        status: 'DRAFT',
      };
      await outboundService.list(query);
      await outboundService.listPickTasks(query);
    }
    assert.deepEqual(
      calls.map(([, query]) => query.warehouseId),
      [undefined, undefined, 2, 2, 3, 3, undefined, undefined]
    );
    assert.equal('warehouseId' in calls[0][1], false);
    assert.equal(calls[2][1].page, 2);
    assert.equal(calls[2][1].search, 'SO');
  } finally {
    get.mock.restore();
  }
});

test('all-scope create requires warehouse before mounting the form; single scope uses given warehouse', () => {
  session();
  const h = rig(() => CreateDialog({ onClose() {}, onCreated() {} }));
  const tree = h.render();
  const contents = tree.props.children;
  const selector = contents.props.children[0].props.children;
  assert.equal(selector.props.label, 'Kho xuất hàng');
  assert.equal(selector.props.required, true);
  assert.deepEqual(
    selector.props.options.map((option) => option.value),
    ['2', '3']
  );
  assert.equal(contents.type.name, 'FormDialogContent');
  session('warehouse:2');
  const single = rig(() => CreateDialog({ warehouseId: 2, onClose() {}, onCreated() {} })).render();
  const fields = single.props.children;
  assert.equal(fields.props.warehouseField.props.children.props.value, 'Kho A');
  assert.equal(fields.props.warehouseField.props.children.props.disabled, true);
  assert.equal(fields.props.warehouseId, 2);
});

test('create in all scope sends selected warehouse, opens saved order and blocks double submission', async () => {
  session();
  let opened;
  let finish;
  const create = mock.method(
    outboundService,
    'createOrder',
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  try {
    const h = rig(() =>
      useOutboundCreate(
        3,
        [
          {
            id: 8,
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
        (order) => {
          opened = order;
        }
      )
    );
    const f = fillDraft(h);
    const pending = f.submit();
    await f.submit();
    assert.equal(create.mock.callCount(), 1);
    assert.equal(create.mock.calls[0].arguments[0].warehouseId, 3);
    assert.equal(create.mock.calls[0].arguments[0].items[0].quantity, '2.5');
    finish({ id: 90, warehouseId: 3 });
    await pending;
    assert.deepEqual(opened, { id: 90, warehouseId: 3 });
  } finally {
    create.mock.restore();
  }
});

test('all-scope actions ignore late completion after header switches and block unauthorized or foreign single-scope writes', async () => {
  session();
  let finish;
  let refreshed = 0;
  const h = rig(() =>
    useOutboundAction(3, () => {
      refreshed++;
    })
  );
  const action = h.render();
  const pending = action.run(
    'OUTBOUND.CREATE',
    'Saved',
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  finish();
  await pending;
  assert.equal(refreshed, 0);
  assert.equal(await action.run('OUTBOUND.CREATE', 'Saved', async () => {}), 'blocked');
  assert.equal(await h.render().run('OUTBOUND.CREATE', 'Saved', async () => {}), 'blocked');
  session('all', ['OUTBOUND.READ']);
  assert.equal(await h.render().run('OUTBOUND.CREATE', 'Saved', async () => {}), 'blocked');
});

test('all → A → B → all queries hide old data and ignore responses that arrive out of order', async () => {
  let key = 'all';
  const resolves = [];
  const fetch = () => new Promise((resolve) => resolves.push(resolve));
  const h = rig(() => useScopedResource(key, true, fetch), false);
  const jobs = [];
  for (const next of ['all', 'warehouse:2', 'warehouse:3', 'all']) {
    key = next;
    const r = h.render();
    assert.equal(r.data, undefined);
    jobs.push(r.reload());
  }
  resolves[3]({ scope: 'all', total: 8 });
  await jobs[3];
  for (const index of [2, 1, 0]) {
    resolves[index]({ scope: 'old', total: 1 });
    await jobs[index];
  }
  assert.deepEqual(h.render().data, { scope: 'all', total: 8 });
});
