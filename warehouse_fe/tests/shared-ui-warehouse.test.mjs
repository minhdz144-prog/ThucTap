import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
import { useAuthStore } from '@/stores/auth.store';
import { getRequestWarehouseId } from '@/lib/api-warehouse';
import { localDateTimeMinimum, isFutureDateTime } from '@/lib/date-time';
import { outboundDraftSchema } from '@/features/outbound/schemas/outbound.schema';
import { expiryBadge } from '@/features/reports/utils/expiry.utils';
import { DateTimeInput } from '@/components/ui/datetime-input';
import { InventoryMatrixPage } from '@/features/reports/components/inventory-matrix-page';
import { LedgerPage } from '@/features/ledger/components/ledger-page';
import { CycleCountsPage } from '@/features/cycle-counts/components/cycle-counts-page';
import { ReturnsPage } from '@/features/returns/components/returns-page';
import {
  PutawayPage,
  TransferPage,
} from '@/features/warehouse-workflows/components/warehouse-workflow-pages';

function withSession(Component) {
  useAuthStore.getState().setSession({
    user: {
      id: 'all-ui',
      name: 'Admin',
      email: 'admin@example.com',
      permissions: [],
      assignments: [
        {
          role: 'ADMIN',
          warehouseId: null,
          warehouse: null,
          permissions: [
            'REPORT.READ',
            'PUTAWAY.CONFIRM',
            'TRANSFER.CREATE',
            'STOCK.ADJUST',
            'STOCK.READ',
            'OUTBOUND.RETURN',
          ],
        },
      ],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey('all');
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, get) => get());
  try {
    return renderToStaticMarkup(createElement(WmsSessionProvider, null, createElement(Component)));
  } finally {
    snapshot.mock.restore();
  }
}
test('all-mode report/workflow pages render reusable filters and tables rather than warehouse selection gates', () => {
  for (const Component of [
    InventoryMatrixPage,
    LedgerPage,
    CycleCountsPage,
    ReturnsPage,
    PutawayPage,
    TransferPage,
  ]) {
    const html = withSession(Component);
    assert.match(html, /kết quả/);
    assert.doesNotMatch(html, /Chọn một kho để xem/);
    assert.match(html, /Xoá lọc/);
  }
});
test('aggregate list requests omit a fallback warehouse while actions preserve their explicit warehouse', () => {
  const session = {
    workingWarehouseKey: 'all',
    user: { assignments: [{ warehouseId: '2' }, { warehouseId: '7' }] },
  };
  for (const url of [
    '/reports/stock-ledger',
    '/reports/inventory-visual',
    '/cycle-counts',
    '/inbound/putaway/tasks',
    '/transfer/requests',
    '/master-data/locations',
  ]) {
    assert.equal(getRequestWarehouseId({ url }, session), null, url);
    assert.equal(getRequestWarehouseId({ url, params: { warehouseId: 7 } }, session), '7');
  }
  assert.equal(
    getRequestWarehouseId({ url: '/transfer/requests', data: { warehouseId: 7 } }, session),
    '7'
  );
});
test('date minima use local values and planned delivery rejects past dates', () => {
  const now = new Date(2026, 9, 7, 14, 30, 45);
  assert.equal(localDateTimeMinimum('date', now), '2026-10-07');
  assert.equal(localDateTimeMinimum('datetime-local', now), '2026-10-07T14:30');
  assert.equal(isFutureDateTime('2026-10-07T14:30', now), true);
  assert.equal(isFutureDateTime('2026-10-07T14:29', now), false);
  assert.equal(isFutureDateTime('', now), true);
  const delivery = outboundDraftSchema.shape.deliveryDate;
  assert.equal(delivery.safeParse('2000-01-01T09:00').success, false);
  assert.equal(delivery.safeParse('2999-01-01T09:00').success, true);
  const html = renderToStaticMarkup(
    createElement(DateTimeInput, { futureOnly: true, value: '', onValueChange() {} })
  );
  assert.match(html, /min="\d{4}-\d{2}-\d{2}T\d{2}:\d{2}"/);
  assert.match(html, /Chọn ngày từ hiện tại/);
});
test('expiry badges distinguish expired, today, soon, safe and no-expiry stock without negative day labels', () => {
  assert.deepEqual(expiryBadge(-3), { status: 'Quá hạn 3 ngày', tone: 'danger' });
  assert.equal(expiryBadge(0).status, 'Hết hạn hôm nay');
  assert.equal(expiryBadge(3).tone, 'warning');
  assert.equal(expiryBadge(8).tone, 'success');
  assert.equal(expiryBadge(null).status, 'Không hạn dùng');
});
