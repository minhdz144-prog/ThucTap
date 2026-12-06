import './storage.mjs';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { clearQueryCache, getQueryClient } from '@/lib/query-client';
import axios from 'axios';
import { useAuthStore } from '@/stores/auth.store';
import { API_BASE_URL } from '@/constants/app';
import { toast } from 'sonner';
import { SESSION_EXPIRED_MESSAGE, SESSION_NOTICE_KEY } from '@/constants';
import { mock } from 'node:test';

let adapter;
axios.defaults.adapter = (config) => adapter(config);
const { apiClient, captureApiScope } = await import('@/lib/api-client');
const user = {
  id: 'test-user',
  name: 'User',
  email: 'test@example.com',
  assignments: [
    { role: 'RECEIVER', warehouseId: '1', warehouse: 'Kho 1', permissions: [] },
    { role: 'RECEIVER', warehouseId: '2', warehouse: 'Kho 2', permissions: [] },
  ],
  permissions: [],
};
const response = (config, data, status = 200) => ({
  config,
  data,
  status,
  statusText: String(status),
  headers: {},
});
function unauthorized(config) {
  return new axios.AxiosError(
    'Unauthorized',
    'ERR_BAD_REQUEST',
    config,
    undefined,
    response(config, { message: 'Unauthorized' }, 401)
  );
}
beforeEach(() => {
  globalThis.window ??= { localStorage: globalThis.localStorage };
  useAuthStore
    .getState()
    .setSession({ user, accessToken: 'old-access', refreshToken: 'test-refresh' });
  const client = getQueryClient();
  client.setDefaultOptions({
    ...client.getDefaultOptions(),
    queries: { ...client.getDefaultOptions().queries, retryDelay: 0, gcTime: Infinity },
  });
});
afterEach(clearQueryCache);

test('raw query transport does not fetch other pages and rejects a response from an old warehouse', async () => {
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:1');
  const scope = captureApiScope('/inventory', { warehouseId: '1' });
  let requests = 0;
  adapter = async (config) => {
    requests++;
    assert.equal(config.headers.get('X-Warehouse-Id'), '1');
    return response(config, {
      data: { items: [{ id: '9007199254740993' }], pagination: { total: 10000, totalPages: 500 } },
    });
  };
  const result = await apiClient.read('/inventory', { page: 1, pageSize: 20 }, scope);
  assert.equal(result.data.pagination.total, 10000);
  assert.equal(result.data.items[0].id, '9007199254740993');
  assert.equal(requests, 1);
  adapter = async (config) => {
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
    return response(config, { oldWarehouse: true });
  };
  await assert.rejects(apiClient.read('/inventory', {}, scope), axios.CanceledError);
});

test('a warehouse switch during refresh preserves rotated account tokens without retrying the old write', async () => {
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:1');
  let writes = 0;
  adapter = async (config) => {
    if (config.url.endsWith('/auth/refresh')) {
      useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
      return response(config, {
        data: { user, accessToken: 'obsolete-access', refreshToken: 'obsolete-refresh' },
      });
    }
    writes++;
    throw unauthorized(config);
  };
  await assert.rejects(apiClient.post('/outbound/orders', { warehouseId: 1 }), axios.CanceledError);
  assert.equal(writes, 1);
  assert.equal(useAuthStore.getState().accessToken, 'obsolete-access');
});

test('request carries the current bearer token and preserves base URL and response body', async () => {
  adapter = async (config) => {
    assert.equal(config.baseURL, API_BASE_URL);
    assert.equal(config.headers.Authorization, 'Bearer old-access');
    assert.deepEqual(config.params, { warehouseId: 2 });
    return response(config, { data: ['result'], message: 'ok' });
  };
  assert.deepEqual(await apiClient.get('/inventory', { warehouseId: 2 }), {
    data: ['result'],
    message: 'ok',
  });
});

test('concurrent 401 responses share a refresh and retry with renewed tokens', async () => {
  let refreshes = 0;
  let retries = 0;
  adapter = async (config) => {
    if (config.url.endsWith('/auth/refresh')) {
      refreshes++;
      assert.deepEqual(JSON.parse(config.data), { refreshToken: 'test-refresh' });
      await new Promise((resolve) => setImmediate(resolve));
      return response(config, {
        data: { user, accessToken: 'new-access', refreshToken: 'new-refresh' },
      });
    }
    if (!config._retry) throw unauthorized(config);
    retries++;
    assert.equal(config.headers.Authorization, 'Bearer new-access');
    return response(config, { ok: true });
  };
  assert.deepEqual(await Promise.all([apiClient.get('/first'), apiClient.get('/second')]), [
    { ok: true },
    { ok: true },
  ]);
  assert.equal(refreshes, 1);
  assert.equal(retries, 2);
  assert.equal(useAuthStore.getState().accessToken, 'new-access');
});

test('login 401 never refreshes or clears an existing session', async () => {
  const urls = [];
  adapter = async (config) => {
    urls.push(config.url);
    throw unauthorized(config);
  };
  await assert.rejects(
    apiClient.post('/auth/login', { email: 'test@example.com', password: 'wrong' })
  );
  assert.deepEqual(urls, ['/auth/login']);
  assert.equal(useAuthStore.getState().accessToken, 'old-access');
});

test('a rejected refresh expires the session and redirects to login', async () => {
  let redirect;
  globalThis.window = {
    location: {
      pathname: '/admin/inventory',
      assign: (url) => {
        redirect = url;
      },
    },
  };
  adapter = async (config) => {
    throw unauthorized(config);
  };
  try {
    await assert.rejects(apiClient.get('/inventory'));
    assert.equal(useAuthStore.getState().accessToken, null);
    assert.equal(useAuthStore.getState().refreshToken, null);
    assert.equal(redirect, '/');
  } finally {
    delete globalThis.window;
  }
});

test('transient refresh failures preserve the session for retry', async () => {
  adapter = async (config) => {
    if (config.url.endsWith('/auth/refresh'))
      throw new axios.AxiosError('Network Error', 'ERR_NETWORK', config);
    throw unauthorized(config);
  };
  await assert.rejects(apiClient.get('/inventory'), /Network Error/);
  assert.equal(useAuthStore.getState().accessToken, 'old-access');
  assert.equal(useAuthStore.getState().refreshToken, 'test-refresh');
});

test('missing refresh token clears a failed protected session', async () => {
  useAuthStore.setState({ refreshToken: null });
  adapter = async (config) => {
    throw unauthorized(config);
  };
  await assert.rejects(apiClient.get('/inventory'));
  assert.equal(useAuthStore.getState().isAuthenticated, false);
});

test('warehouse header follows switches, all warehouses clears it, and explicit resource warehouse wins', async () => {
  const captured = [];
  adapter = async (config) => {
    captured.push(config.headers.get('X-Warehouse-Id'));
    return response(config, {});
  };
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:1');
  await apiClient.get('/inventory');
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  await apiClient.get('/inventory');
  await apiClient.get('/inbound/receipts', { warehouseId: 1 });
  await apiClient.post('/inbound/receipts/cancel', { receiptId: 5, warehouseId: 1 });
  await apiClient.postForm('/inbound/opening-stock/preview?warehouseId=1', new FormData());
  useAuthStore.getState().setWorkingWarehouseKey('all');
  useAuthStore.getState().setUser({
    ...user,
    assignments: [
      ...user.assignments,
      { role: 'ADMIN', warehouseId: null, warehouse: null, permissions: [] },
    ],
  });
  await apiClient.get('/inventory');
  assert.deepEqual(captured, ['1', '2', '1', '1', '1', undefined]);
});

test('a removed warehouse assignment falls back to the same warehouse shown by the session provider', async () => {
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:99');
  adapter = async (config) => {
    assert.equal(config.headers.get('X-Warehouse-Id'), '1');
    return response(config, {});
  };
  await apiClient.get('/inventory');
});

for (const status of [403, 409]) {
  test(`${status} is announced by toast and the error remains available to callers`, async () => {
    const announced = mock.method(toast, 'error', () => 'test-toast');
    adapter = async (config) => {
      throw new axios.AxiosError(
        'failure',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        response(config, { message: `Thông báo ${status}` }, status)
      );
    };
    try {
      await assert.rejects(apiClient.get('/inbound/receipts'));
      assert.equal(announced.mock.calls[0].arguments[0], `Thông báo ${status}`);
      assert.equal(useAuthStore.getState().accessToken, 'old-access');
    } finally {
      announced.mock.restore();
    }
  });
}

test('401 after a successful refresh expires the retried session and preserves the notice across redirect', async () => {
  let notice;
  const announced = mock.method(toast, 'error', () => 'test-toast');
  globalThis.window = {
    location: { pathname: '/admin/inbound', assign() {} },
    sessionStorage: {
      setItem(key, value) {
        notice = [key, value];
      },
    },
  };
  adapter = async (config) => {
    if (config.url.endsWith('/auth/refresh'))
      return response(config, {
        data: { user, accessToken: 'new-access', refreshToken: 'new-refresh' },
      });
    throw unauthorized(config);
  };
  try {
    await assert.rejects(apiClient.get('/inventory'));
    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(announced.mock.callCount(), 1);
    assert.deepEqual(notice, [SESSION_NOTICE_KEY, SESSION_EXPIRED_MESSAGE]);
  } finally {
    announced.mock.restore();
    delete globalThis.window;
  }
});

test('pagination is capped before sending a GET and smaller sizes and filters are preserved', async () => {
  const params = { page: 3, pageSize: 100, limit: 50, warehouseId: 2, search: 'rice' };
  adapter = async (config) => {
    assert.deepEqual(config.params, { ...params, pageSize: 20, limit: 20 });
    return response(config, {});
  };
  await apiClient.get('/inventory', params);
  assert.equal(params.pageSize, 100);
  adapter = async (config) => {
    assert.deepEqual(config.params, { page: 1, limit: 1, pageSize: 10 });
    return response(config, {});
  };
  await apiClient.get('/reports/inventory', { page: 1, limit: 1, pageSize: 10 });
});

for (const succeeds of [false, true]) {
  test(`TanStack retries a GET twice and ${succeeds ? 'returns the third attempt' : 'propagates the final error'}`, async () => {
    let attempts = 0;
    adapter = async (config) => {
      attempts++;
      if (succeeds && attempts === 3) return response(config, { ok: true });
      throw new axios.AxiosError(
        'Unavailable',
        'ERR_BAD_RESPONSE',
        config,
        undefined,
        response(config, {}, 503)
      );
    };
    if (succeeds) assert.deepEqual(await apiClient.get('/inventory'), { ok: true });
    else await assert.rejects(apiClient.get('/inventory'), /Unavailable/);
    assert.equal(attempts, 3);
  });
}

test('TanStack retries network failures; permanent errors, cancellations and writes are not retried', async () => {
  for (const [call, failure, expected] of [
    [
      () => apiClient.get('/inventory'),
      (config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config),
      3,
    ],
    [
      () => apiClient.get('/inventory'),
      (config) =>
        new axios.AxiosError(
          'Bad request',
          'ERR_BAD_REQUEST',
          config,
          undefined,
          response(config, {}, 400)
        ),
      1,
    ],
    [
      () => apiClient.get('/inventory'),
      (config) => new axios.CanceledError('Cancelled', config),
      1,
    ],
    [
      () => apiClient.post('/outbound/orders', {}),
      (config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config),
      1,
    ],
    [
      () => apiClient.put('/inventory', {}),
      (config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config),
      1,
    ],
    [
      () => apiClient.patch('/inventory', {}),
      (config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config),
      1,
    ],
    [
      () => apiClient.delete('/inventory'),
      (config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config),
      1,
    ],
  ]) {
    let attempts = 0;
    adapter = async (config) => {
      attempts++;
      throw failure(config);
    };
    await assert.rejects(call());
    assert.equal(attempts, expected);
  }
});

test('identical concurrent GETs share one TanStack request and subsequent reload fetches fresh data', async () => {
  let attempts = 0;
  adapter = async (config) => {
    attempts++;
    await new Promise((resolve) => setImmediate(resolve));
    return response(config, { attempt: attempts });
  };
  const results = await Promise.all([
    apiClient.get('/inventory', { page: 1 }),
    apiClient.get('/inventory', { page: 1 }),
  ]);
  assert.deepEqual(results, [{ attempt: 1 }, { attempt: 1 }]);
  assert.equal(attempts, 1);
  assert.deepEqual(await apiClient.get('/inventory', { page: 1 }), { attempt: 2 });
});

test('warehouse and account changes clear cached reads and cancel requests from the previous scope', async () => {
  let attempts = 0;
  let fail;
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:1');
  const client = getQueryClient();
  client.setQueryData(['api', user.id, 'warehouse:1', '/old'], { old: true });
  adapter = async (config) => {
    attempts++;
    return new Promise((_resolve, reject) => {
      fail = () => reject(new axios.AxiosError('Network Error', 'ERR_NETWORK', config));
    });
  };
  const request = apiClient.get('/inventory');
  const rejected = assert.rejects(request);
  await new Promise((resolve) => setImmediate(resolve));
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
  await rejected;
  fail();
  assert.equal(attempts, 1);
  assert.equal(client.getQueryCache().getAll().length, 0);
  client.setQueryData(['api', user.id, 'warehouse:2', '/old'], { old: true });
  useAuthStore.getState().setSession({
    user: { ...user, id: 'another-user' },
    accessToken: 'other-access',
    refreshToken: 'other-refresh',
  });
  assert.equal(client.getQueryCache().getAll().length, 0);
});

test('global Master Data reads and writes omit warehouse headers in all and single scopes', async () => {
  const captured = [];
  adapter = async (config) => {
    captured.push(config);
    return response(config, { data: [] });
  };
  for (const key of ['all', 'warehouse:1', 'warehouse:2', 'all']) {
    useAuthStore.getState().setWorkingWarehouseKey(key);
    for (const url of [
      '/master-data/categories',
      '/master-data/uoms',
      '/master-data/skus',
      '/master-data/barcode-targets',
    ]) {
      await apiClient.get(url);
    }
    await apiClient.post('/master-data/categories', { code: 'VEG', name: 'Rau' });
    await apiClient.put('/master-data/uoms/1', { name: 'KG' });
    await apiClient.post('/master-data/barcodes', { skuUomId: 4, barcode: '123' });
    await apiClient.post('/master-data/uoms/convert', { skuId: 3, fromUomId: 4, quantity: 1 });
    await apiClient.delete('/master-data/categories/1');
  }
  assert.equal(captured.length, 36);
  for (const config of captured) {
    assert.equal(config.headers.get('X-Warehouse-Id'), undefined);
    assert.equal(config.params?.warehouseId, undefined);
    if (config.data) assert.equal(JSON.parse(config.data).warehouseId, undefined);
    assert.equal(config.headers.Authorization, 'Bearer old-access');
  }
});

test('warehouse switches preserve and deduplicate in-flight global reads; account changes cancel them', async () => {
  const client = getQueryClient();
  let complete;
  let attempts = 0;
  adapter = async (config) => {
    attempts++;
    return new Promise((resolve) => {
      complete = () => resolve(response(config, { global: true }));
    });
  };
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:1');
  const first = apiClient.get('/master-data/skus');
  await new Promise((resolve) => setImmediate(resolve));
  for (const key of ['warehouse:2', 'all', 'warehouse:1'])
    useAuthStore.getState().setWorkingWarehouseKey(key);
  const second = apiClient.get('/master-data/skus');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(attempts, 1);
  complete();
  assert.deepEqual(await Promise.all([first, second]), [{ global: true }, { global: true }]);
  assert.deepEqual(client.getQueryData(['api', user.id, 'global', '/master-data/skus', null]), {
    global: true,
  });
  const pending = apiClient.get('/master-data/uoms');
  const rejected = assert.rejects(pending);
  await new Promise((resolve) => setImmediate(resolve));
  useAuthStore.getState().setUser({ ...user, id: 'new-global-user' });
  await rejected;
  complete();
  assert.equal(client.getQueryCache().getAll().length, 0);
});

test('a global read can retry after the warehouse header changes', async () => {
  let attempts = 0;
  adapter = async (config) => {
    attempts++;
    assert.equal(config.headers.get('X-Warehouse-Id'), undefined);
    if (attempts === 1) {
      useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
      throw new axios.AxiosError('Network Error', 'ERR_NETWORK', config);
    }
    return response(config, { ok: true });
  };
  assert.deepEqual(await apiClient.get('/master-data/categories'), { ok: true });
  assert.equal(attempts, 2);
});

test('successful cross-warehouse writes invalidate both warehouses and aggregate reads for the same account', async () => {
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:1');
  const client = getQueryClient();
  const keys = ['warehouse:1', 'warehouse:2', 'warehouse:3', 'all'].map((scope) => [
    'api',
    user.id,
    scope,
    '/inventory',
  ]);
  keys.forEach((key) => client.setQueryData(key, { stock: 1 }));
  client.setQueryData(['api', 'different-user', 'warehouse:1', '/inventory'], { stock: 2 });
  adapter = async (config) => response(config, { success: true });
  await apiClient.post('/transfer/requests', { warehouseId: '1', destinationWarehouseId: '2' });
  assert.deepEqual(
    keys.map((key) => client.getQueryState(key).isInvalidated),
    [true, true, false, true]
  );
  assert.equal(
    client.getQueryState(['api', 'different-user', 'warehouse:1', '/inventory']).isInvalidated,
    false
  );
});
test('aggregate inventory and receipt lists do not silently narrow a multi-warehouse employee to the first assignment', async () => {
  useAuthStore.getState().setWorkingWarehouseKey('all');
  adapter = async (config) => {
    assert.equal(config.headers.get('X-Warehouse-Id'), undefined);
    return response(config, {});
  };
  for (const path of ['/inventory', '/inventory/summary', '/inventory/8', '/inbound/receipts/list'])
    await apiClient.get(path);
});

test('all successful write transports notify mounted resources, but failed writes and read-only POSTs do not', async () => {
  const { subscribeResourceWrites } = await import('@/lib/resource-refresh');
  const notifications = [];
  const stop = subscribeResourceWrites((id) => notifications.push(id));
  try {
    adapter = async (config) => response(config, { ok: true });
    await apiClient.post('/users', {});
    await apiClient.put('/users/1', {});
    await apiClient.patch('/users/1', {});
    await apiClient.delete('/users/1');
    await apiClient.postForm('/upload', new FormData());
    assert.deepEqual(notifications, Array(5).fill(user.id));
    for (const path of [
      '/master-data/uoms/convert',
      '/master-data/uoms/convert-exact',
      '/inbound/lots/validate',
      '/inbound/opening-stock/preview?warehouseId=1',
      '/inbound/putaway/suggest',
    ])
      await apiClient.post(path, {});
    assert.equal(notifications.length, 5);
    adapter = async () => {
      throw new Error('offline');
    };
    await assert.rejects(apiClient.post('/users', {}));
    assert.equal(notifications.length, 5);
  } finally {
    stop();
  }
});

test('successful write cancels a cached read begun before the change and lets the next GET read fresh records', async () => {
  let release;
  adapter = async (config) =>
    config.method === 'get'
      ? await new Promise((resolve) => {
          release = () => resolve(response(config, { old: true }));
        })
      : response(config, { ok: true });
  const old = apiClient.get('/users');
  const cancelled = assert.rejects(old);
  await new Promise((resolve) => setImmediate(resolve));
  await apiClient.post('/users', {});
  await cancelled;
  release();
  adapter = async (config) => response(config, { fresh: true });
  assert.deepEqual(await apiClient.get('/users'), { fresh: true });
});
