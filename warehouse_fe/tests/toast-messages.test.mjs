import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { toast, Toaster as SonnerToaster } from 'sonner';
import axios from 'axios';
import { SESSION_NOTICE_KEY, SESSION_EXPIRED_MESSAGE, PERMISSION } from '@/constants';
import { showToastMessage } from '@/lib/toast-message';
import { getWmsErrorMessage } from '@/lib/api-error';
import { i18n } from '@/lib/i18n';
import { useToastError } from '@/hooks/use-toast-error';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { Toaster } from '@/components/ui/sonner';
import { useOutboundAction } from '@/features/outbound/hooks/use-outbound-action';
import { useAuthStore } from '@/stores/auth.store';
import { rig } from './helpers/wms-rig.mjs';

test('native Sonner IDs deduplicate API and feature messages while keeping different types distinct', () => {
  toast.dismiss();
  const id = showToastMessage('error', 'Không thể lưu phiếu.');
  assert.equal(showToastMessage('error', 'Không thể lưu phiếu.'), id);
  const success = showToastMessage('success', 'Không thể lưu phiếu.');
  assert.notEqual(success, id);
  assert.equal(toast.getToasts().filter((item) => item.id === id).length, 1);
  assert.equal(showToastMessage('info', '   '), undefined);
  toast.dismiss();
});

test('messages use the active language and repeated validation attempts still announce errors', async () => {
  const error = mock.method(toast, 'error', () => 'test-error');
  try {
    await i18n.changeLanguage('en');
    const state = rig(() => useToastError(null), false, true);
    const [, report] = state.render();
    report('Không tìm thấy dữ liệu');
    report('Không tìm thấy dữ liệu');
    assert.equal(state.render()[0], 'Không tìm thấy dữ liệu');
    assert.equal(error.mock.callCount(), 2);
    assert.equal(error.mock.calls[0].arguments[0], 'No data found');
    assert.equal(error.mock.calls[0].arguments[1].id, error.mock.calls[1].arguments[1].id);
    report(null);
    assert.equal(state.render()[0], null);
    assert.equal(error.mock.callCount(), 2);
  } finally {
    error.mock.restore();
    await i18n.changeLanguage('vi');
  }
});

test('workflow notifications use Sonner without colored message cards and retain retry/loading controls', () => {
  const messages = [];
  const mocks = ['error', 'success', 'info'].map((type) =>
    mock.method(toast, type, (message) => {
      messages.push([type, message]);
      return type;
    })
  );
  let retried = false;
  try {
    const state = rig(
      () =>
        WorkflowFeedback({
          error: 'Lỗi tải dữ liệu.',
          success: 'Đã lưu.',
          info: 'Ô kệ gợi ý.',
          loading: true,
          onRetry: () => {
            retried = true;
          },
        }),
      false,
      true
    );
    const tree = state.render();
    state.effects().forEach((effect) => effect());
    assert.deepEqual(
      messages.map(([type]) => type),
      ['error', 'success', 'info']
    );
    const children = tree.props.children.filter(Boolean);
    assert.equal(children.length, 2);
    assert.equal(children[0].props.role, 'status');
    children[1].props.onClick();
    assert.equal(retried, true);
    state.render();
    state.effects().forEach((effect) => effect());
    assert.equal(messages.length, 3);
  } finally {
    mocks.forEach((item) => item.mock.restore());
  }
});

test('root uses the standard Sonner renderer and consumes a redirected session notice once', () => {
  const storage = new Map([[SESSION_NOTICE_KEY, '1']]);
  const original = window.sessionStorage;
  window.sessionStorage = {
    getItem: (key) => storage.get(key) ?? null,
    removeItem: (key) => storage.delete(key),
  };
  const error = mock.method(toast, 'error', () => 'session');
  try {
    const state = rig(() => Toaster(), false, true);
    const tree = state.render();
    assert.equal(tree.type, SonnerToaster);
    assert.equal(tree.props.closeButton, true);
    assert.equal(tree.props.richColors, true);
    const [effect] = state.effects();
    effect();
    effect();
    assert.equal(storage.has(SESSION_NOTICE_KEY), false);
    assert.equal(error.mock.callCount(), 1);
    assert.equal(error.mock.calls[0].arguments[0], SESSION_EXPIRED_MESSAGE);
  } finally {
    error.mock.restore();
    window.sessionStorage = original;
  }
});

test('403/409 formatting is identical at the interceptor and feature, including message arrays', () => {
  for (const status of [403, 409]) {
    for (const data of [
      { message: ['Không thể lưu.', 'Thử lại.'] },
      { error: 'Bị từ chối.' },
      {},
    ]) {
      const error = new axios.AxiosError(
        'Request failed',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        { status, data }
      );
      const message = getWmsErrorMessage(error);
      const id = showToastMessage('error', message);
      assert.equal(showToastMessage('error', getWmsErrorMessage(error)), id);
      assert.equal(toast.getToasts().filter((item) => item.id === id).length, 1);
    }
  }
  toast.dismiss();
});

test('operation success is announced before a closing callback and failure never emits success', async () => {
  useAuthStore.getState().setSession({
    user: {
      id: 'operator',
      name: 'Operator',
      email: 'operator@example.com',
      assignments: [
        {
          role: 'MANAGER',
          warehouseId: '1',
          warehouse: 'Kho 1',
          permissions: [PERMISSION.OUTBOUND.CREATE],
        },
      ],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:1');
  const events = [];
  const success = mock.method(toast, 'success', () => {
    events.push('toast');
    return 'success';
  });
  const failed = mock.method(toast, 'error', () => 'failure');
  try {
    const state = rig(
      () =>
        useOutboundAction(1, () => {
          events.push('closed');
        }),
      true,
      true
    );
    await state.render().run(PERMISSION.OUTBOUND.CREATE, 'Đã tạo phiếu.', async () => {});
    assert.deepEqual(events, ['toast', 'closed']);
    await state.render().run(PERMISSION.OUTBOUND.CREATE, 'Đã tạo phiếu.', async () => {
      throw new Error('Lỗi lưu.');
    });
    assert.equal(success.mock.callCount(), 1);
    assert.equal(failed.mock.callCount(), 1);
  } finally {
    success.mock.restore();
    failed.mock.restore();
  }
});
