import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime.js';
import '@/lib/i18n';
import { PermissionModuleList } from '@/features/users/components/permission-module-list';
import { RoleOverview } from '@/features/users/components/role-overview';
import { RolePermissions } from '@/features/users/components/role-permissions';
import { RolePermissionEditor } from '@/features/users/components/role-permission-editor';
import { usePermissionFilters } from '@/features/users/hooks/use-permission-filters';
import {
  filterPermissionModules,
  groupPermissionsByModule,
  parseModuleFilter,
} from '@/features/users/utils/permission-modules';

const permission = (module, action) => ({
  module,
  action,
  code: `${module}.${action}`,
  description: `${action.toLowerCase()} ${module.toLowerCase()}`,
});
const catalog = [
  ...['DELETE', 'UPDATE', 'CREATE', 'READ'].map((action) => permission('CATEGORY', action)),
  permission('BARCODE', 'CREATE'),
  permission('INVENTORY', 'READ'),
  permission('INVENTORY', 'EXPORT'),
  permission('CUSTOM', 'RECONCILE_BATCH'),
];

test('module counts distinguish full, partial and ungranted permissions without adding CRUD actions', () => {
  const original = structuredClone(catalog);
  const groups = groupPermissionsByModule(catalog, [
    'CATEGORY.READ',
    'CATEGORY.CREATE',
    'CATEGORY.UPDATE',
    'CATEGORY.DELETE',
    'INVENTORY.READ',
  ]);
  assert.deepEqual(
    groups.map(({ module }) => module),
    ['CATEGORY', 'INVENTORY', 'BARCODE', 'CUSTOM']
  );
  const category = groups.find(({ module }) => module === 'CATEGORY');
  assert.equal(category.access, 'full');
  assert.equal(category.grantedCount, 4);
  assert.equal(category.totalCount, 4);
  assert.deepEqual(
    category.actions.map(({ label }) => label),
    ['Xem', 'Tạo', 'Chỉnh sửa', 'Xóa']
  );
  const inventory = groups.find(({ module }) => module === 'INVENTORY');
  assert.equal(inventory.access, 'partial');
  assert.equal(inventory.grantedCount, 1);
  assert.equal(inventory.totalCount, 2);
  const barcode = groups.find(({ module }) => module === 'BARCODE');
  assert.equal(barcode.access, 'none');
  assert.equal(barcode.totalCount, 1);
  assert.deepEqual(
    barcode.actions.map(({ action }) => action),
    ['CREATE']
  );
  assert.equal(
    groups.find(({ module }) => module === 'CUSTOM').actions[0].label,
    'RECONCILE BATCH'
  );
  assert.deepEqual(catalog, original);
});

test('full modules precede partial modules and unassigned modules, with alphabetical order within each group', () => {
  const permissions = ['ZETA', 'GAMMA', 'EPSILON', 'DELTA', 'BETA', 'ALPHA'].flatMap((module) =>
    ['READ', 'CREATE'].map((action) => permission(module, action))
  );
  const codes = [
    'ZETA.READ',
    'ZETA.CREATE',
    'BETA.READ',
    'BETA.CREATE',
    'GAMMA.READ',
    'ALPHA.READ',
  ];
  const groups = groupPermissionsByModule(permissions, codes);
  assert.deepEqual(
    groups.map(({ module, access }) => [module, access]),
    [
      ['BETA', 'full'],
      ['ZETA', 'full'],
      ['ALPHA', 'partial'],
      ['GAMMA', 'partial'],
      ['DELTA', 'none'],
      ['EPSILON', 'none'],
    ]
  );
  assert.deepEqual(filterPermissionModules(groups, 'read', 'all'), groups);
  assert.deepEqual(
    filterPermissionModules(groups, '', 'partial').map(({ module }) => module),
    ['ALPHA', 'GAMMA']
  );
  // Editing a grant reclassifies the module and moves it to the appropriate group.
  assert.deepEqual(
    groupPermissionsByModule(permissions, [...codes, 'ALPHA.CREATE']).map(({ module }) => module),
    ['ALPHA', 'BETA', 'ZETA', 'GAMMA', 'DELTA', 'EPSILON']
  );
});

test('permission view and editor keep their single primary filter visible without an extra filter panel', () => {
  const role = {
    id: '1',
    code: 'VIEWER',
    name: 'Viewer',
    description: null,
    isActive: true,
    permissions: catalog,
  };
  const view = renderToStaticMarkup(
    createElement(
      SearchParamsContext.Provider,
      { value: new URLSearchParams() },
      createElement(RolePermissions, {
        roles: [role],
        permissions: catalog,
        selectedCode: role.code,
        onSelectRole() {},
        onEditRole() {},
        canUpdate: true,
        loading: false,
      })
    )
  );
  const editor = renderToStaticMarkup(
    createElement(RolePermissionEditor, {
      permissions: catalog,
      permissionCodes: [],
      onTogglePermission() {},
      disabled: false,
    })
  );
  for (const markup of [view, editor]) {
    assert.match(markup, /Tìm module hoặc quyền<\/span><svg[^>]*aria-hidden="true"/);
    assert.doesNotMatch(markup, /Lọc thêm|>\s*Bộ lọc<\/button>/);
    assert.match(markup, /aria-label="Xoá lọc"/);
    assert.match(markup, />4<\/strong> kết quả/);
    assert.equal((markup.match(/>4<\/strong> kết quả/g) ?? []).length, 1);
    assert.match(markup, /aria-label="Lọc module theo quyền được cấp"/);
  }
});

test('clearing the shared permission filters resets search and access together and retains unrelated URL state', () => {
  const previousWindow = globalThis.window;
  const location = {
    href: 'http://localhost/admin/permissions?search=category&access=partial&warehouse=2#modules',
  };
  const replacements = [];
  globalThis.window = {
    location,
    history: {
      replaceState(_state, _unused, url) {
        replacements.push(url);
        location.href = new URL(url, location.href).href;
      },
    },
  };
  try {
    let filters;
    function CaptureFilters() {
      filters = usePermissionFilters();
      return null;
    }
    renderToStaticMarkup(
      createElement(
        SearchParamsContext.Provider,
        { value: new URLSearchParams('search=category&access=partial&warehouse=2') },
        createElement(CaptureFilters)
      )
    );
    filters.reset();
    assert.deepEqual(replacements, ['/admin/permissions?warehouse=2#modules']);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('search supports module code, Vietnamese name without accents, action and permission description', () => {
  const groups = groupPermissionsByModule(catalog, ['CATEGORY.READ']);
  for (const query of [' category ', 'danh muc', 'CATEGORY.DELETE', 'delete', 'chinh sua', 'xóa']) {
    assert.deepEqual(
      filterPermissionModules(groups, query, 'all').map(({ module }) => module),
      ['CATEGORY']
    );
  }
  assert.deepEqual(
    filterPermissionModules(groups, 'xuat', 'all').map(({ module }) => module),
    ['INVENTORY']
  );
  assert.deepEqual(filterPermissionModules(groups, 'barcode', 'partial'), []);
  assert.equal(filterPermissionModules(groups, '', 'none').length, 3);
  assert.equal(filterPermissionModules(groups, '', 'full').length, 0);
  assert.deepEqual(filterPermissionModules(groups, 'no-matches', 'all'), []);
  // Search keeps the entire module so counts and ungranted actions remain visible.
  assert.equal(filterPermissionModules(groups, 'delete', 'all')[0].totalCount, 4);
});

test('empty catalogs, duplicate codes, code-derived actions and future modules are handled', () => {
  assert.deepEqual(groupPermissionsByModule([], []), []);
  const future = { code: 'FUTURE_MODULE.SYNC', module: '', action: '', description: null };
  const groups = groupPermissionsByModule(
    [future, future],
    ['FUTURE_MODULE.SYNC', 'FUTURE_MODULE.SYNC']
  );
  assert.equal(groups.length, 1);
  assert.equal(groups[0].module, 'FUTURE_MODULE');
  assert.equal(groups[0].label, 'FUTURE MODULE');
  assert.equal(groups[0].totalCount, 1);
  assert.equal(groups[0].grantedCount, 1);
  assert.equal(groups[0].actions[0].action, 'SYNC');
  assert.equal(groups[0].actions[0].permission.code, future.code);
  assert.equal(parseModuleFilter('partial'), 'partial');
  assert.equal(parseModuleFilter('invalid'), 'all');
  assert.equal(parseModuleFilter(null), 'all');
});

test('changing selected role grants recomputes each module without retaining previous grants', () => {
  for (const codes of [
    [],
    catalog.map(({ code }) => code),
    ['CATEGORY.READ'],
    ['INVENTORY.EXPORT'],
  ]) {
    const groups = groupPermissionsByModule(catalog, codes);
    assert.equal(
      groups.reduce((sum, group) => sum + group.grantedCount, 0),
      codes.length
    );
    assert.deepEqual(
      groups
        .flatMap(({ actions }) => actions)
        .filter(({ granted }) => granted)
        .map(({ permission }) => permission.code)
        .sort(),
      [...codes].sort()
    );
  }
});

test('read-only module groups expose accordion controls, counts and text alternatives with no table or checkbox', () => {
  const groups = groupPermissionsByModule(catalog, ['CATEGORY.READ']);
  const markup = renderToStaticMarkup(createElement(PermissionModuleList, { groups }));
  assert.doesNotMatch(markup, /<table|type="checkbox"/);
  assert.match(markup, /aria-expanded="true"/);
  assert.match(markup, /aria-controls=/);
  assert.match(markup, /Một phần/);
  assert.match(markup, /Chưa được cấp/);
  assert.match(markup, /Được cấp/);
  assert.match(markup, /CATEGORY.DELETE/);
});

test('edit groups render labelled checked and unchecked inputs and respect saving state', () => {
  const groups = groupPermissionsByModule(catalog, ['CATEGORY.READ']);
  const markup = renderToStaticMarkup(
    createElement(PermissionModuleList, {
      groups,
      onTogglePermission() {},
      disabled: true,
    })
  );
  assert.equal((markup.match(/type="checkbox"/g) ?? []).length, catalog.length);
  assert.equal((markup.match(/ checked=""/g) ?? []).length, 1);
  assert.equal((markup.match(/ disabled=""/g) ?? []).length, catalog.length);
  assert.match(markup, /aria-label="Xem · CATEGORY \(CATEGORY.READ\)"/);
  assert.match(markup, /aria-label="Xuất · INVENTORY \(INVENTORY.EXPORT\)"/);
});

test('many modules start collapsed except the first; search opens matching modules', () => {
  const groups = groupPermissionsByModule(
    Array.from({ length: 8 }, (_, index) => permission(`MODULE_${index}`, 'READ')),
    []
  );
  const collapsed = renderToStaticMarkup(createElement(PermissionModuleList, { groups }));
  assert.equal((collapsed.match(/aria-expanded="true"/g) ?? []).length, 1);
  assert.equal((collapsed.match(/aria-expanded="false"/g) ?? []).length, 7);
  const expanded = renderToStaticMarkup(
    createElement(PermissionModuleList, { groups, expandMatches: true })
  );
  assert.equal((expanded.match(/aria-expanded="true"/g) ?? []).length, 8);
});

test('overview exposes inactive status, real counts and preserves edit visibility', () => {
  const role = {
    id: '1',
    code: 'VIEWER',
    name: 'Viewer',
    description: null,
    isActive: false,
    permissions: [],
  };
  const props = {
    role,
    roles: [role],
    permissionCount: 0,
    moduleCount: 0,
    onSelectRole() {},
    onEditRole() {},
  };
  const markup = renderToStaticMarkup(createElement(RoleOverview, { ...props, canUpdate: false }));
  assert.match(markup, /Đã vô hiệu hóa/);
  assert.match(markup, /Module có quyền/);
  assert.match(markup, /Chưa có mô tả vai trò/);
  assert.doesNotMatch(markup, /Chỉnh sửa vai trò/);
  assert.match(
    renderToStaticMarkup(createElement(RoleOverview, { ...props, canUpdate: true })),
    /Chỉnh sửa vai trò/
  );
});

test('permission view handles loading, missing roles, zero grants and empty searches', () => {
  const role = {
    id: '1',
    code: 'VIEWER',
    name: 'Viewer',
    description: null,
    isActive: true,
    permissions: [],
  };
  const base = {
    roles: [role],
    permissions: catalog,
    selectedCode: 'VIEWER',
    onSelectRole() {},
    onEditRole() {},
    canUpdate: true,
    loading: false,
  };
  const renderView = (props, search = '') =>
    renderToStaticMarkup(
      createElement(
        SearchParamsContext.Provider,
        { value: new URLSearchParams(search) },
        createElement(RolePermissions, { ...base, ...props })
      )
    );
  const loading = renderView({ loading: true });
  assert.match(loading, /Đang tải vai trò và quyền/);
  assert.doesNotMatch(loading, /Chỉnh sửa vai trò/);
  assert.match(renderView({ roles: [] }), /Chưa có vai trò/);
  assert.match(renderView({ permissions: [] }), /Vai trò này chưa được cấp quyền/);
  assert.match(renderView({}), /Vai trò này chưa được cấp quyền/);
  const grantedRole = { ...role, permissions: [catalog.find((p) => p.code === 'CATEGORY.READ')] };
  assert.match(
    renderView({ roles: [grantedRole] }, 'search=missing'),
    /Không tìm thấy module phù hợp/
  );
  assert.match(
    renderView({ roles: [grantedRole] }, 'access=full'),
    /Không tìm thấy module phù hợp/
  );
});

test('role overview hides ungranted actions and empty modules while the editor retains them', () => {
  const role = {
    id: '1',
    code: 'VIEWER',
    name: 'Viewer',
    description: null,
    isActive: true,
    permissions: catalog.filter((p) => ['CATEGORY.READ', 'INVENTORY.EXPORT'].includes(p.code)),
  };
  const renderView = (search = '') =>
    renderToStaticMarkup(
      createElement(
        SearchParamsContext.Provider,
        { value: new URLSearchParams(search) },
        createElement(RolePermissions, {
          roles: [role],
          permissions: catalog,
          selectedCode: role.code,
          onSelectRole() {},
          onEditRole() {},
          canUpdate: true,
          loading: false,
        })
      )
    );
  const view = renderView();
  assert.match(view, /CATEGORY.READ/);
  assert.match(view, /INVENTORY.EXPORT/);
  assert.match(view, /Một phần/);
  for (const code of [
    'CATEGORY.CREATE',
    'CATEGORY.UPDATE',
    'CATEGORY.DELETE',
    'INVENTORY.READ',
    'BARCODE.CREATE',
    'CUSTOM.RECONCILE_BATCH',
  ]) {
    assert.ok(!view.includes(code), `${code} must not be rendered`);
  }
  assert.doesNotMatch(view, />BARCODE<|>CUSTOM<|Chưa được cấp/);
  assert.match(view, />2<\/strong> kết quả/);
  assert.match(renderView('search=CATEGORY.DELETE'), /Không tìm thấy module phù hợp/);
  assert.doesNotMatch(renderView('search=CATEGORY.DELETE'), /CATEGORY.READ/);
  assert.match(renderView('access=partial'), /CATEGORY.READ/);
  assert.match(renderView('access=none'), /CATEGORY.READ/);
  const editor = renderToStaticMarkup(
    createElement(RolePermissionEditor, {
      permissions: catalog,
      permissionCodes: role.permissions.map((p) => p.code),
      onTogglePermission() {},
      disabled: false,
    })
  );
  assert.match(editor, /CATEGORY.DELETE/);
  assert.match(editor, /BARCODE.CREATE/);
  assert.equal((editor.match(/type="checkbox"/g) ?? []).length, catalog.length);
});
