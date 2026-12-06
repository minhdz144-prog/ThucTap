import './storage.mjs';
import '@/lib/i18n';
import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { UserTable } from '@/features/users/components/user-table';
import { UserDetails, UserRoleDetails } from '@/features/users/components/user-details';
import { canManageUserAccount } from '@/features/users/utils/user-account-access';
import { rig } from './helpers/wms-rig.mjs';

const permission = (module, action) => ({
  code: `${module}.${action}`,
  module,
  action,
  description: null,
});
const role = {
  id: 'role',
  code: 'RECEIVER',
  name: 'Nhân viên nhập hàng',
  isActive: true,
  permissions: [permission('INBOUND', 'READ'), permission('INBOUND', 'CREATE')],
};
const assignment = {
  id: 'assignment',
  roleCode: role.code,
  roleName: role.name,
  warehouseId: '2',
  warehouseName: 'Kho A',
  isActive: true,
  expiresAt: null,
};
const user = {
  id: 'target',
  fullName: 'Người Dùng',
  email: 'user@example.com',
  phone: '0901234567',
  birthDay: '2000-01-01',
  gender: 'Nam',
  status: 'ACTIVE',
  roles: [assignment],
};
const actor = {
  id: 'actor',
  assignments: [{ role: 'WH_MANAGER', warehouseId: '2' }],
};
const tableProps = {
  items: [user],
  loading: false,
  total: 1,
  page: 1,
  pageSize: 10,
  canView: true,
  canUpdate: (target) => canManageUserAccount(actor, target),
  canDelete: (target) => canManageUserAccount(actor, target),
  onAction() {},
  onPageChange() {},
  onPageSizeChange() {},
};
const render = (Component, props) => renderToStaticMarkup(createElement(Component, props));

test('desktop and mobile user rows show separate view, edit, lock and delete buttons', () => {
  const markup = render(UserTable, tableProps);
  for (const label of ['Xem', 'Sửa', 'Khóa', 'Xóa']) {
    assert.equal(markup.split(`aria-label="${label} tài khoản Người Dùng"`).length - 1, 2);
  }
  assert.doesNotMatch(markup, /Quản lý tài khoản và vai trò/);
});

test('peer accounts retain view while edit, lock and delete are hidden', () => {
  const peer = { ...user, roles: [{ ...assignment, roleCode: 'WH_MANAGER' }] };
  const markup = render(UserTable, { ...tableProps, items: [peer] });
  assert.match(markup, /aria-label="Xem tài khoản Người Dùng"/);
  for (const label of ['Sửa', 'Khóa', 'Xóa'])
    assert.doesNotMatch(markup, new RegExp(`aria-label="${label} tài khoản`));
});

test('locked rows offer unlock and keep delete independent of update permission', () => {
  const locked = { ...user, status: 'LOCKED' };
  const markup = render(UserTable, { ...tableProps, items: [locked], canDelete: () => false });
  assert.match(markup, /aria-label="Mở khóa tài khoản Người Dùng"/);
  assert.doesNotMatch(markup, /aria-label="Khóa tài khoản|aria-label="Xóa tài khoản/);
  const deleteOnly = render(UserTable, { ...tableProps, canUpdate: () => false });
  assert.match(deleteOnly, /aria-label="Xóa tài khoản Người Dùng"/);
  assert.doesNotMatch(deleteOnly, /aria-label="Sửa tài khoản|aria-label="Khóa tài khoản/);
});

test('each row action dispatches its own mode and the correct account', () => {
  const calls = [];
  const tree = rig(
    () => UserTable({ ...tableProps, onAction: (...args) => calls.push(args) }),
    false
  ).render();
  const actionColumn = tree.props.columns.find((column) => column.id === 'action');
  const controls = actionColumn.render(user).props.children;
  controls.forEach((button) => button.props.onClick());
  assert.deepEqual(
    calls.map(([target, action]) => [target.id, action]),
    [
      ['target', 'view'],
      ['target', 'edit'],
      ['target', 'lock'],
      ['target', 'delete'],
    ]
  );
  const lockedControls = actionColumn.render({ ...user, status: 'LOCKED' }).props.children;
  lockedControls[2].props.onClick();
  assert.equal(calls.at(-1)[1], 'unlock');
});

test('view shows personal information and role permissions without editing fields or mutations', () => {
  const markup = render(UserDetails, { user, roles: [role] });
  for (const value of [
    user.fullName,
    user.email,
    user.phone,
    'Ngày sinh',
    'Giới tính',
    role.name,
    'Kho A',
    '2 quyền',
  ])
    assert.ok(markup.includes(value));
  assert.match(markup, /aria-expanded="false"/);
  assert.match(markup, /hidden=""/);
  assert.doesNotMatch(markup, /<input|<select|Mật khẩu|Lưu thay đổi|Thu hồi|Gán vai trò/);
});

test('role disclosure toggles permissions and shows only rights from that role', () => {
  let expanded = false;
  const state = mock.method(reactHooks, 'useState', () => [
    expanded,
    (update) => {
      expanded = typeof update === 'function' ? update(expanded) : update;
    },
  ]);
  const id = mock.method(reactHooks, 'useId', () => 'role-permissions');
  try {
    let tree = UserRoleDetails({ assignment, role });
    assert.equal(tree.props.children[0].props['aria-expanded'], false);
    tree.props.children[0].props.onClick();
    tree = UserRoleDetails({ assignment, role });
    const markup = renderToStaticMarkup(tree);
    assert.match(markup, /aria-expanded="true"/);
    assert.doesNotMatch(markup, /hidden=""/);
    assert.match(markup, /Nhập hàng|Nhập kho/);
    assert.match(markup, />Xem</);
    assert.match(markup, />Tạo</);
    assert.doesNotMatch(markup, />Xóa</);
    tree.props.children[0].props.onClick();
    assert.equal(expanded, false);
  } finally {
    state.mock.restore();
    id.mock.restore();
  }
});

test('expired, revoked and missing roles do not imply active permission grants', () => {
  const expired = render(UserRoleDetails, {
    assignment: { ...assignment, expiresAt: '2020-01-01' },
    role,
  });
  assert.match(expired, /Đã hết hạn/);
  assert.match(expired, /không còn được cấp/);
  const revoked = render(UserRoleDetails, { assignment: { ...assignment, isActive: false }, role });
  assert.match(revoked, /Đã thu hồi/);
  const missing = render(UserRoleDetails, { assignment });
  assert.match(missing, /Chưa tải được quyền/);
  assert.doesNotMatch(missing, /0 quyền/);
  const empty = render(UserDetails, { user: { ...user, roles: [] }, roles: [] });
  assert.match(empty, /chưa được gán vai trò/);
});
