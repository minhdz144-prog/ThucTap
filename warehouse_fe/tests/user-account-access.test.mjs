import './storage.mjs';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { ACTION_OUTCOME, PERMISSION } from '@/constants';
import { useAuthStore } from '@/stores/auth.store';
import {
  canAssignUserRole,
  canManageUserAccount,
} from '@/features/users/utils/user-account-access';
import { useUserAccount } from '@/features/users/hooks/use-user-account';
import { useCreateUserForm, useRoleAssignmentForm } from '@/features/users/hooks/use-users-forms';
import { useWmsSession } from '@/features/auth/context/session-context';
import { userManagementService as service } from '@/features/users/services/user-management.service';
import { rig } from './helpers/wms-rig.mjs';

const permissions = [PERMISSION.USER.READ, PERMISSION.USER.UPDATE, PERMISSION.USER.DELETE];
const assignment = (role = 'WH_MANAGER', warehouseId = '2') => ({
  role,
  warehouseId,
  warehouse: warehouseId ? `Kho ${warehouseId}` : null,
  permissions,
});
const actor = (assignments = [assignment()]) => ({
  id: 'actor',
  name: 'Actor',
  email: 'actor@example.com',
  assignments,
});
const role = (roleCode = 'WH_MANAGER', warehouseId = '2', overrides = {}) => ({
  id: 'assignment',
  roleCode,
  roleName: roleCode,
  warehouseId,
  warehouseName: warehouseId ? `Kho ${warehouseId}` : null,
  isActive: true,
  expiresAt: null,
  ...overrides,
});
const account = (roles = [role()]) => ({
  id: 'target',
  fullName: 'Target',
  email: 'target@example.com',
  status: 'ACTIVE',
  roles,
});
function session(user = actor()) {
  useAuthStore.getState().setSession({ user, accessToken: 'test', refreshToken: 'test' });
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:2');
}
async function load(h) {
  h.render();
  h.effects().forEach((effect) => effect());
  await setImmediate();
  return h.render();
}

test('same role in a shared warehouse and global admins cannot manage each other', () => {
  assert.equal(canManageUserAccount(actor(), account()), false);
  assert.equal(
    canManageUserAccount(actor([assignment('ADMIN', null)]), account([role('ADMIN', null)])),
    false
  );
  assert.equal(
    canManageUserAccount(actor([assignment('ADMIN', null)]), account([role('ADMIN', '2')])),
    false
  );
  assert.equal(canManageUserAccount(actor(), account([role('WH_MANAGER', null)])), false);
  assert.equal(canManageUserAccount(actor(), { ...account(), id: 'actor' }), false);
});

test('higher levels manage lower levels only within their assigned scope', () => {
  assert.equal(canManageUserAccount(actor(), account([role('RECEIVER')])), true);
  assert.equal(canManageUserAccount(actor(), account([role('RECEIVER', '3')])), false);
  assert.equal(canManageUserAccount(actor(), account([role('ADMIN')])), false);
  assert.equal(
    canManageUserAccount(actor([assignment('PICKER')]), account([role('RECEIVER')])),
    false
  );
  assert.equal(
    canManageUserAccount(actor([assignment('ADMIN', null)]), account([role('RECEIVER')])),
    true
  );
  assert.equal(canManageUserAccount(actor(), account([role('RECEIVER', null)])), false);
  assert.equal(
    canManageUserAccount(actor(), account([role('RECEIVER'), role('VIEWER', '3')])),
    false
  );
  assert.equal(canManageUserAccount(actor(), account([])), false);
  assert.equal(canManageUserAccount(actor([assignment('ADMIN', null)]), account([])), true);
  assert.equal(canManageUserAccount(null, account()), false);
  assert.equal(canManageUserAccount(actor([]), account()), false);
  assert.equal(canManageUserAccount(actor(), undefined), false);
});

test('uses the highest role per scope and ignores inactive or expired assignments', () => {
  const now = Date.parse('2026-10-08T00:00:00Z');
  assert.equal(canManageUserAccount(actor(), account([role('RECEIVER'), role()]), now), false);
  assert.equal(
    canManageUserAccount(actor([assignment('RECEIVER'), assignment()]), account(), now),
    false
  );
  assert.equal(
    canManageUserAccount(
      actor(),
      account([role('RECEIVER'), role('WH_MANAGER', '2', { isActive: false })]),
      now
    ),
    true
  );
  assert.equal(
    canManageUserAccount(
      actor(),
      account([role('RECEIVER'), role('WH_MANAGER', '2', { expiresAt: '2026-10-08T00:00:00Z' })]),
      now
    ),
    true
  );
  assert.equal(
    canManageUserAccount(
      actor(),
      account([role('WH_MANAGER', '2', { expiresAt: '2026-10-09T00:00:00Z' })]),
      now
    ),
    false
  );
  assert.equal(
    canManageUserAccount(
      actor([assignment('RECEIVER'), assignment('ADMIN', null)]),
      account([role('RECEIVER')])
    ),
    true
  );
  assert.equal(
    canManageUserAccount(actor([assignment(), assignment('ADMIN', '3')]), account()),
    false
  );
  assert.equal(
    canManageUserAccount(
      actor([assignment(), assignment('ADMIN', '2')]),
      account([role('RECEIVER'), role()])
    ),
    true
  );
  assert.equal(
    canManageUserAccount(
      actor([assignment('ADMIN', null)]),
      account([role('RECEIVER'), role('ADMIN', '3')])
    ),
    false
  );
});

test('role grants cannot promote peers, grant globally from a warehouse or cross warehouses', () => {
  assert.equal(canAssignUserRole(actor(), 'RECEIVER', '2'), true);
  for (const [code, warehouseId] of [
    ['ADMIN', '2'],
    ['WH_MANAGER', '2'],
    ['VIEWER', '3'],
    ['VIEWER', null],
  ])
    assert.equal(canAssignUserRole(actor(), code, warehouseId), false);
  const admin = actor([assignment('RECEIVER'), assignment('ADMIN', null)]);
  assert.equal(canAssignUserRole(admin, 'WH_MANAGER', null), true);
  assert.equal(canAssignUserRole(admin, 'ADMIN', '2'), false);
  assert.equal(canAssignUserRole(admin, 'CUSTOM_RECEIVER', '2'), true);
  assert.equal(canAssignUserRole(actor([assignment('CUSTOM_MANAGER')]), 'STAFF', '2'), false);
});

test('account handlers block peer updates, deletion and lock changes even with permissions', async () => {
  session();
  const get = mock.method(service, 'getUser', async () => account());
  const mutations = ['updateUser', 'deleteUser', 'lockUser', 'unlockUser'].map((name) =>
    mock.method(service, name, async () => account())
  );
  try {
    const h = rig(() =>
      useUserAccount(
        'target',
        () => assert.fail('must not save'),
        () => assert.fail('must not delete')
      )
    );
    assert.equal(await h.render().remove(), ACTION_OUTCOME.BLOCKED);
    const a = await load(h);
    assert.equal(a.canManage(PERMISSION.USER.UPDATE), false);
    assert.equal(a.canManage(PERMISSION.USER.DELETE), false);
    assert.equal(
      await a.save({ name: 'Target', email: 'target@example.com', phone: '', password: '' }),
      ACTION_OUTCOME.BLOCKED
    );
    for (const action of ['remove', 'lock', 'unlock'])
      assert.equal(await a[action](), ACTION_OUTCOME.BLOCKED);
    mutations.forEach((mutation) => assert.equal(mutation.mock.callCount(), 0));
  } finally {
    [get, ...mutations].forEach((mutation) => mutation.mock.restore());
  }
});

test('different-role accounts still require the specific update and delete permissions', async () => {
  session(
    actor([{ ...assignment(), permissions: [PERMISSION.USER.READ, PERMISSION.USER.UPDATE] }])
  );
  const get = mock.method(service, 'getUser', async () => account([role('RECEIVER')]));
  const update = mock.method(service, 'updateUser', async () => account());
  const remove = mock.method(service, 'deleteUser', async () => true);
  try {
    const h = rig(() =>
      useUserAccount(
        'target',
        () => {},
        () => {}
      )
    );
    const a = await load(h);
    assert.equal(a.canManage(PERMISSION.USER.UPDATE), true);
    assert.equal(a.canManage(PERMISSION.USER.DELETE), false);
    assert.equal(
      await a.save({ name: 'Target', email: 'target@example.com', phone: '', password: '' }),
      ACTION_OUTCOME.SAVED
    );
    assert.equal(await h.render().remove(), ACTION_OUTCOME.BLOCKED);
    assert.equal(update.mock.callCount(), 1);
    assert.equal(remove.mock.callCount(), 0);
  } finally {
    [get, update, remove].forEach((mutation) => mutation.mock.restore());
  }
});

test('stale handlers are blocked after a warehouse or actor assignment change', async () => {
  session(actor([assignment(), assignment('WH_MANAGER', '3')]));
  const get = mock.method(service, 'getUser', async () => account([role('RECEIVER')]));
  const remove = mock.method(service, 'deleteUser', async () => true);
  try {
    const h = rig(() =>
      useUserAccount(
        'target',
        () => {},
        () => {}
      )
    );
    const a = await load(h);
    useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
    assert.equal(await a.remove(), ACTION_OUTCOME.BLOCKED);
    const b = h.render();
    useAuthStore.getState().setUser(actor([assignment('RECEIVER')]));
    assert.equal(await b.remove(), ACTION_OUTCOME.BLOCKED);
    assert.equal(await h.render().remove(), ACTION_OUTCOME.BLOCKED);
    assert.equal(remove.mock.callCount(), 0);
  } finally {
    [get, remove].forEach((mutation) => mutation.mock.restore());
  }
});

test('a different-role account with delete permission can be deleted after loading', async () => {
  session();
  const get = mock.method(service, 'getUser', async () => account([role('RECEIVER')]));
  const remove = mock.method(service, 'deleteUser', async () => true);
  let deleted = false;
  try {
    const h = rig(() =>
      useUserAccount(
        'target',
        () => {},
        () => {
          deleted = true;
        }
      )
    );
    const a = await load(h);
    assert.equal(a.canManage(PERMISSION.USER.DELETE), true);
    assert.equal(await a.remove(), ACTION_OUTCOME.SAVED);
    assert.equal(remove.mock.callCount(), 1);
    assert.equal(remove.mock.calls[0].arguments[0], 'target');
    assert.equal(deleted, true);
  } finally {
    [get, remove].forEach((mutation) => mutation.mock.restore());
  }
});

test('role assignment and revocation cannot bypass peer account protection', async () => {
  session();
  const assign = mock.method(service, 'assignRole', async () => ({}));
  const revoke = mock.method(service, 'revokeRole', async () => true);
  try {
    const h = rig(() =>
      useRoleAssignmentForm({ user: account(), roles: [], onSaved() {}, onOpenChange() {} })
    );
    const f = h.render();
    f.setForm({ role: 'RECEIVER', warehouseId: '2' });
    const current = h.render();
    assert.equal(current.canManage(PERMISSION.USER.UPDATE), false);
    await current.assign();
    await current.revoke('assignment');
    assert.equal(assign.mock.callCount(), 0);
    assert.equal(revoke.mock.callCount(), 0);
  } finally {
    [assign, revoke].forEach((mutation) => mutation.mock.restore());
  }
});

const availableRoles = ['ADMIN', 'WH_MANAGER', 'RECEIVER', 'VIEWER'].map((code) => ({
  id: code,
  code,
  name: code,
  description: null,
  isActive: true,
  permissions: [],
}));

test('promoted users keep permission union and highest displayed role within the working scope', () => {
  session(
    actor([
      { ...assignment('RECEIVER'), permissions: ['INBOUND.CREATE'] },
      { ...assignment('ADMIN', null), permissions: ['USER.UPDATE'] },
    ])
  );
  useAuthStore.getState().setAvailableWarehouses([
    { id: '2', code: 'WH2', name: 'Kho 2' },
    { id: '3', code: 'WH3', name: 'Kho 3' },
  ]);
  const state = rig(() => useWmsSession()).render();
  assert.equal(state.user.role, 'admin');
  assert.equal(state.can('INBOUND.CREATE'), true);
  assert.equal(state.can('USER.UPDATE'), true);
  useAuthStore.getState().setWorkingWarehouseKey('warehouse:3');
  const otherScope = rig(() => useWmsSession()).render();
  assert.equal(otherScope.can('INBOUND.CREATE'), false);
  assert.equal(otherScope.can('USER.UPDATE'), true);
});

test('assignment handlers reject a peer/higher role, invalid role and foreign/global scope before sending', async () => {
  session();
  const assign = mock.method(service, 'assignRole', async () => ({}));
  try {
    const h = rig(() =>
      useRoleAssignmentForm({
        user: account([role('VIEWER')]),
        roles: availableRoles,
        onSaved() {},
        onOpenChange() {},
      })
    );
    for (const form of [
      { role: 'ADMIN', warehouseId: '2' },
      { role: 'WH_MANAGER', warehouseId: '2' },
      { role: 'RECEIVER', warehouseId: '3' },
      { role: 'RECEIVER', warehouseId: '' },
      { role: 'MISSING_ROLE', warehouseId: '2' },
    ]) {
      h.render().setForm(form);
      await h.render().assign();
    }
    assert.equal(assign.mock.callCount(), 0);
    h.render().setForm({ role: 'RECEIVER', warehouseId: '2' });
    await h.render().assign();
    assert.equal(assign.mock.callCount(), 1);
    assert.deepEqual(assign.mock.calls[0].arguments, [
      'target',
      { role: 'RECEIVER', warehouseId: 2 },
    ]);
  } finally {
    assign.mock.restore();
  }
});

test('adding a higher secondary role enables management while a secondary peer role on the target still protects it', async () => {
  session(actor([assignment('RECEIVER'), assignment('ADMIN', null)]));
  const assign = mock.method(service, 'assignRole', async () => ({}));
  try {
    const h = rig(() =>
      useRoleAssignmentForm({
        user: account([role('RECEIVER')]),
        roles: availableRoles,
        onSaved() {},
        onOpenChange() {},
      })
    );
    h.render().setForm({ role: 'WH_MANAGER', warehouseId: '2' });
    await h.render().assign();
    assert.equal(assign.mock.callCount(), 1);
    const peer = rig(() =>
      useRoleAssignmentForm({
        user: account([role('RECEIVER'), role('ADMIN', '3')]),
        roles: availableRoles,
        onSaved() {},
        onOpenChange() {},
      })
    );
    peer.render().setForm({ role: 'WH_MANAGER', warehouseId: '2' });
    await peer.render().assign();
    assert.equal(assign.mock.callCount(), 1);
  } finally {
    assign.mock.restore();
  }
});

test('creating a user applies the same initial role and scope limits and prevents duplicate requests', async () => {
  session(actor([{ ...assignment(), permissions: [...permissions, 'USER.CREATE'] }]));
  let finish;
  const create = mock.method(
    service,
    'createUser',
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  try {
    const h = rig(() =>
      useCreateUserForm({ open: false, roles: availableRoles, onOpenChange() {}, onSaved() {} })
    );
    const fields = { name: 'New User', email: 'new@example.com', password: 'new-user-password' };
    for (const form of [
      { role: 'ADMIN', warehouseId: '2' },
      { role: 'WH_MANAGER', warehouseId: '2' },
      { role: 'RECEIVER', warehouseId: '3' },
      { role: 'RECEIVER', warehouseId: '' },
    ]) {
      h.render().setForm({ ...fields, ...form });
      await h.render().submit();
    }
    assert.equal(create.mock.callCount(), 0);
    h.render().setForm({ ...fields, role: 'RECEIVER', warehouseId: '2' });
    const f = h.render();
    const saving = f.submit();
    await f.submit();
    assert.equal(create.mock.callCount(), 1);
    finish({});
    await saving;
  } finally {
    create.mock.restore();
  }
});
