import './storage.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { rig } from './helpers/wms-rig.mjs';
import { useAuthStore } from '@/stores/auth.store';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useResourceRefresh } from '@/hooks/use-resource-refresh';
import { notifyResourceWrite } from '@/lib/resource-refresh';
import { calendarView, clampCalendarValue } from '@/lib/date-picker';
import { futureDateTimeMinimum, isFutureTimestamp } from '@/lib/date-time';
import {
  outboundScheduleSchema,
  outboundDraftSchema,
} from '@/features/outbound/schemas/outbound.schema';
import { outboundScheduleBounds } from '@/features/outbound/utils/outbound-schedule';
import { assignmentView } from '@/features/operations/utils/assignment-view';
import { useOperationAssignment } from '@/features/operations/hooks/use-operation-assignment';
import { assignmentService } from '@/features/operations/services/assignment.service';
import { useCreateUserForm, useRoleAssignmentForm } from '@/features/users/hooks/use-users-forms';
import { useOutboundSchedule } from '@/features/outbound/hooks/use-outbound-schedule';

function session() {
  useAuthStore.getState().setSession({
    user: {
      id: '42',
      name: 'QA',
      email: 'qa@example.test',
      assignments: [
        {
          role: 'ADMIN',
          warehouseId: '2',
          warehouse: 'QA',
          permissions: [
            'OPERATION.READ',
            'OPERATION.ASSIGN',
            'OPERATION.APPROVE',
            'OUTBOUND.CREATE',
          ],
        },
      ],
    },
    accessToken: 'fixture',
    refreshToken: 'fixture',
  });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}
function browserEvents() {
  const before = {
    document: Object.getOwnPropertyDescriptor(globalThis, 'document'),
    navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
  };
  const doc = new EventTarget();
  doc.visibilityState = 'visible';
  Object.defineProperty(globalThis, 'document', { value: doc, configurable: true });
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
  const win = new EventTarget();
  window.addEventListener = win.addEventListener.bind(win);
  window.removeEventListener = win.removeEventListener.bind(win);
  return {
    doc,
    win,
    restore() {
      for (const key of ['document', 'navigator']) {
        if (before[key]) Object.defineProperty(globalThis, key, before[key]);
        else delete globalThis[key];
      }
      delete window.addEventListener;
      delete window.removeEventListener;
    },
  };
}
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

test('calendar hides past and post-delivery days, bounds same-day times and clamps selection', () => {
  const min = '2026-10-12T17:11',
    max = '2026-10-13T08:00';
  const view = calendarView('2026-10', '2026-10-13T09:00', min, max);
  assert.deepEqual(
    view.days.filter((day) => day.visible).map((day) => day.label),
    [12, 13]
  );
  assert.equal(view.timeMaximum, '08:00');
  assert.equal(view.nextDisabled, true);
  assert.equal(view.previousDisabled, true);
  assert.equal(calendarView('2026-10', min, min, max).timeMinimum, '17:11');
  assert.equal(clampCalendarValue('2026-10-13T09:00', min, max), max);
  assert.equal(clampCalendarValue('2026-10-12T09:00', min, max), min);
  assert.equal(clampCalendarValue(min, min, '2026-10-11T09:00'), undefined);
});

test('datetime controls round beyond current minute, including midnight', () => {
  assert.equal(
    futureDateTimeMinimum('datetime-local', new Date(2026, 9, 12, 23, 59, 45)),
    '2026-10-13T00:00'
  );
  assert.equal(isFutureTimestamp('2026-10-12T17:11', new Date(2026, 9, 12, 17, 11, 45)), false);
  assert.equal(isFutureTimestamp('2026-10-12T17:12', new Date(2026, 9, 12, 17, 11, 45)), true);
});

test('create/edit/schedule schemas reject missing delivery, malformed or past due and due after delivery', () => {
  const deliveryDate = '2999-10-12T17:11';
  const draft = {
    orderNo: 'SO-QA',
    customerName: 'QA',
    customerPhone: '',
    shippingAddress: 'QA',
    note: '',
    items: [{ skuId: '1', quantity: '1', unitPrice: '0' }],
  };
  for (const pickingDueAt of ['2999-10-13T09:00', 'invalid', '2000-10-12T09:00']) {
    assert.equal(outboundScheduleSchema.safeParse({ deliveryDate, pickingDueAt }).success, false);
    assert.equal(
      outboundDraftSchema.safeParse({ ...draft, deliveryDate, pickingDueAt }).success,
      false
    );
  }
  assert.equal(
    outboundScheduleSchema.safeParse({ deliveryDate: '', pickingDueAt: '2999-10-12T09:00' })
      .success,
    false
  );
  for (const pickingDueAt of ['', deliveryDate, '2999-10-12T09:00'])
    assert.equal(outboundScheduleSchema.safeParse({ deliveryDate, pickingDueAt }).success, true);
  assert.deepEqual(outboundScheduleBounds(deliveryDate, '2999-10-12T09:00'), {
    deliveryMinimum: '2999-10-12T09:00',
    pickingMaximum: deliveryDate,
    pickingDisabled: false,
  });
  assert.equal(outboundScheduleBounds('').pickingDisabled, true);
});

test('schedule handler rejects directly typed invalid deadlines before API write', async () => {
  session();
  const errors = [],
    writes = [];
  const h = rig(() =>
    useOutboundSchedule({
      order: {
        id: 1,
        warehouseId: 2,
        deliveryDate: '2999-10-12T17:11',
        status: 'DRAFT',
        items: [],
      },
      actions: {
        run: (...args) => writes.push(args),
        validationError: (error) => errors.push(error.message),
      },
    })
  );
  h.render().setDue('2999-10-13T09:00');
  await h.render().save();
  h.render().setDelivery('2000-01-01T00:00');
  await h.render().save();
  assert.equal(writes.length, 0);
  assert.equal(errors.length, 2);
});

test('only managers can assign another employee; all accounts must use independent review', () => {
  const data = {
    candidates: [
      { id: 42, fullName: 'Self' },
      { id: 43, fullName: 'Staff' },
    ],
    assignment: { assignedTo: 43, createdBy: 42, status: 'PENDING_APPROVAL' },
    documentCreatedBy: 40,
  };
  const manager = assignmentView('OUTBOUND', data, '42', () => true);
  assert.deepEqual(
    manager.candidates.map((candidate) => candidate.value),
    ['43']
  );
  assert.equal(manager.selfReview, true); // even with another employee, assignment creator cannot approve
  assert.equal(
    assignmentView(
      'OUTBOUND',
      { ...data, assignment: { ...data.assignment, createdBy: 40, updatedBy: 42 } },
      '42',
      () => true
    ).selfReview,
    true
  );
  const employee = assignmentView('OUTBOUND', data, '43', () => false);
  assert.deepEqual(
    employee.candidates.map((candidate) => candidate.value),
    []
  );
  assert.equal(employee.selfReview, true);
  assert.equal(employee.canAssign, false);
  assert.equal(
    assignmentView('OUTBOUND', data, '42', (permission) => permission === 'OPERATION.APPROVE')
      .canAssign,
    false
  );
  assert.equal(
    assignmentView('OUTBOUND', data, '42', (permission) => permission === 'OPERATION.ASSIGN')
      .canAssign,
    false
  );
});

test('assignment selection is invalidated after employee permission is removed; forged self-selection is blocked', async () => {
  session();
  let candidates = [
    { id: 42, fullName: 'Self' },
    { id: 43, fullName: 'Staff' },
  ];
  const detail = mock.method(assignmentService, 'detail', async () => ({ candidates }));
  const write = mock.method(assignmentService, 'assign', async () => ({}));
  const h = rig(() => useOperationAssignment('OUTBOUND', 1, 2));
  try {
    await h.render().resource.reload();
    h.render().setSelection('42');
    await h.render().assign();
    assert.equal(write.mock.callCount(), 0);
    h.render().setSelection('43');
    assert.equal(h.render().selection, '43');
    candidates = [{ id: 42 }];
    await h.render().resource.refresh();
    assert.equal(h.render().selection, '');
    await h.render().assign();
    assert.equal(write.mock.callCount(), 0);
  } finally {
    detail.mock.restore();
    write.mock.restore();
  }
});

test('mounted resources refresh on writes/focus/reconnect/poll, retain data, and ignore other identities or hidden tabs', async (t) => {
  session();
  const browser = browserEvents();
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let data = [{ id: 1 }],
    calls = 0,
    finish;
  const fetcher = async () => {
    calls++;
    return finish
      ? await new Promise((resolve) => {
          finish = resolve;
        })
      : data;
  };
  const h = rig(() => useScopedResource('42:2:staff', true, fetcher));
  const cleanup = [];
  try {
    h.render();
    for (const effect of h.effects()) {
      const stop = effect();
      if (stop) cleanup.push(stop);
    }
    await flush();
    assert.deepEqual(h.render().data, [{ id: 1 }]);
    data = [{ id: 1 }, { id: 2 }];
    notifyResourceWrite('another-user');
    t.mock.timers.tick(100);
    await flush();
    assert.equal(calls, 1);
    notifyResourceWrite('42');
    t.mock.timers.tick(100);
    await flush();
    assert.deepEqual(h.render().data, data);
    finish = true;
    browser.win.dispatchEvent(new Event('focus'));
    t.mock.timers.tick(100);
    await flush();
    assert.equal(h.render().loading, false);
    assert.deepEqual(h.render().data, data);
    finish([{ id: 3 }]);
    finish = undefined;
    await flush();
    assert.deepEqual(h.render().data, [{ id: 3 }]);
    const beforeHidden = calls;
    browser.doc.visibilityState = 'hidden';
    t.mock.timers.tick(30_000);
    await flush();
    assert.equal(calls, beforeHidden);
    browser.doc.visibilityState = 'visible';
    browser.doc.dispatchEvent(new Event('visibilitychange'));
    t.mock.timers.tick(100);
    await flush();
    assert.equal(calls, beforeHidden + 1);
    navigator.onLine = false;
    t.mock.timers.tick(30_000);
    await flush();
    assert.equal(calls, beforeHidden + 1);
    navigator.onLine = true;
    browser.win.dispatchEvent(new Event('online'));
    t.mock.timers.tick(100);
    await flush();
    assert.equal(calls, beforeHidden + 2);
    t.mock.timers.tick(30_000);
    await flush();
    assert.equal(calls, beforeHidden + 3);
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    notifyResourceWrite('42');
    t.mock.timers.tick(30_000);
    await flush();
    assert.equal(calls, beforeHidden + 3);
  } finally {
    cleanup.reverse().forEach((stop) => stop());
    browser.restore();
    t.mock.timers.reset();
  }
});

test('disabled resource refresh does not register timers or listeners', (t) => {
  session();
  const browser = browserEvents();
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let reads = 0;
  const h = rig(() =>
    useResourceRefresh(false, async () => {
      reads++;
    })
  );
  try {
    h.render();
    for (const effect of h.effects()) effect();
    notifyResourceWrite('42');
    browser.win.dispatchEvent(new Event('focus'));
    t.mock.timers.tick(60_000);
    assert.equal(reads, 0);
  } finally {
    browser.restore();
    t.mock.timers.reset();
  }
});

test('global mounted options keep refreshing after the working warehouse changes', async (t) => {
  session();
  const browser = browserEvents();
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let reads = 0;
  const h = rig(
    () =>
      useResourceRefresh(true, async () => {
        reads++;
      }),
    false,
    true
  );
  const cleanups = [];
  try {
    h.render();
    for (const effect of h.effects()) {
      const stop = effect();
      if (stop) cleanups.push(stop);
    }
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    h.render();
    for (const effect of h.effects()) {
      const stop = effect();
      if (stop) cleanups.push(stop);
    }
    notifyResourceWrite('42');
    t.mock.timers.tick(100);
    await flush();
    assert.equal(reads, 1);
  } finally {
    cleanups.forEach((stop) => stop());
    browser.restore();
    t.mock.timers.reset();
  }
});

test('refreshing role options preserves create-user and role-assignment drafts', (t) => {
  session();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const previousSet = window.setTimeout,
    previousClear = window.clearTimeout;
  window.setTimeout = globalThis.setTimeout;
  window.clearTimeout = globalThis.clearTimeout;
  let roles = [],
    user = { id: '43', assignments: [] };
  const h = rig(
    () => ({
      create: useCreateUserForm({ open: true, roles, onOpenChange() {}, onSaved() {} }),
      assignment: useRoleAssignmentForm({ user, roles, onOpenChange() {}, onSaved() {} }),
    }),
    true,
    true
  );
  try {
    h.render();
    h.effects().forEach((effect) => effect());
    t.mock.timers.tick(1);
    h.render().create.setForm((form) => ({ ...form, name: 'Draft name' }));
    h.render().assignment.setForm({ role: 'STAFF', warehouseId: '2' });
    roles = [{ code: 'STAFF', isActive: true }];
    user = { ...user };
    h.render();
    h.effects().forEach((effect) => effect());
    t.mock.timers.tick(1);
    assert.equal(h.render().create.form.name, 'Draft name');
    assert.deepEqual(h.render().assignment.form, { role: 'STAFF', warehouseId: '2' });
  } finally {
    window.setTimeout = previousSet;
    window.clearTimeout = previousClear;
    t.mock.timers.reset();
  }
});
