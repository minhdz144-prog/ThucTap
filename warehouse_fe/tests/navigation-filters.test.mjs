import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { createElement } from 'react';
import { reactHooks } from './helpers/react-runtime.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { navGroups, navItems, PERMISSION, ROUTES } from '@/constants';
import { canAccessRoute } from '@/features/auth/utils/permissions';
import { getAccessibleNavGroups, matchesNavRoute } from '@/lib/navigation';
import { FilterBar } from '@/components/common/filter-bar';
import { DateRangeFilter } from '@/components/common/date-range-filter';
import { DateRangePopover } from '@/components/common/date-range-popover';
import { rig } from './helpers/wms-rig.mjs';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime.js';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
import { useAuthStore } from '@/stores/auth.store';
import { NavLinks } from '@/components/layouts/wms-nav-links';

function elements(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(elements);
  return [tree, ...elements(tree.props?.children)];
}
const find = (tree, predicate) => elements(tree).find(predicate);

test('compact date filter describes selected dates and clears both bounds without clearing other criteria', () => {
  const changes = [];
  const props = {
    label: 'Ngày giao dịch',
    from: '2026-10-01',
    to: '2026-10-08',
    onFromChange: (value) => changes.push(['from', value]),
    onToChange: (value) => changes.push(['to', value]),
  };
  const state = rig(() => DateRangePopover(props), false);
  let tree = state.render();
  const trigger = find(tree, (element) => element.props?.['aria-label']);
  assert.equal(trigger.props['aria-label'], 'Ngày giao dịch: 01/10/2026 – 08/10/2026');
  const dates = find(tree, (element) => element.type === DateRangeFilter);
  assert.equal(dates.props.from, props.from);
  assert.equal(dates.props.to, props.to);
  const clear = find(tree, (element) => element.props?.children === 'Xóa ngày');
  assert.equal(clear.props.disabled, false);
  clear.props.onClick();
  assert.deepEqual(changes, [
    ['from', ''],
    ['to', ''],
  ]);
  props.from = '';
  props.to = '';
  tree = state.render();
  assert.equal(
    find(tree, (element) => element.props?.['aria-label']).props['aria-label'],
    'Ngày giao dịch'
  );
  assert.equal(
    find(tree, (element) => element.props?.children === 'Xóa ngày').props.disabled,
    true
  );
});

test('seven navigation groups expose every existing route exactly once', () => {
  assert.equal(navGroups.length, 7);
  const grouped = navGroups.flatMap((group) => group.items.map((item) => item.href));
  assert.equal(grouped.length, new Set(grouped).size);
  assert.deepEqual([...grouped].sort(), navItems.map((item) => item.href).sort());
  assert.equal(matchesNavRoute(`${ROUTES.INBOUND}/receipts/12`, ROUTES.INBOUND), true);
  assert.equal(matchesNavRoute(`${ROUTES.INBOUND}-other`, ROUTES.INBOUND), false);
});

test('group entry resolves to an allowed child, with denied children and empty groups removed', () => {
  const codes = new Set([PERMISSION.REPORT.READ]);
  const groups = getAccessibleNavGroups((href) => canAccessRoute(codes, href));
  const inventory = groups.find((group) => group.id === 'inventory');
  assert.deepEqual(
    inventory.items.map((item) => item.href),
    [ROUTES.REPORTS, ROUTES.LEDGER]
  );
  assert.equal(inventory.items[0].href, ROUTES.REPORTS);
  assert.equal(
    groups.some((group) => group.id === 'administration'),
    false
  );
  assert.deepEqual(
    getAccessibleNavGroups(() => false),
    []
  );
  // Recalculate on warehouse/permission changes without retaining inaccessible siblings.
  const receiverGroups = getAccessibleNavGroups((href) =>
    canAccessRoute(new Set([PERMISSION.INBOUND.CREATE]), href)
  );
  assert.equal(
    receiverGroups.some((group) => group.id === 'inventory'),
    false
  );
});

test('additional filters can collapse while active values and counts remain visible; clear resets hidden selects', () => {
  const changes = [];
  const props = {
    query: 'rice',
    onQueryChange: (value) => changes.push(['query', value]),
    placeholder: 'Search',
    resultCount: 8,
    additionalActiveCount: 1,
    selects: [
      {
        label: 'Trạng thái',
        value: '',
        options: [{ value: '', label: 'Tất cả' }],
        onChange: (value) => changes.push(['status', value]),
      },
      {
        label: 'Ô kệ',
        value: 'BIN-1',
        options: [
          { value: '', label: 'Tất cả' },
          { value: 'BIN-1', label: 'BIN-1' },
        ],
        onChange: (value) => changes.push(['bin', value]),
      },
    ],
    children: createElement(DateRangeFilter, {
      label: 'Ngày tạo',
      from: '2026-10-01',
      to: '',
      onFromChange() {},
      onToChange() {},
    }),
  };
  const state = rig(() => FilterBar(props), false);
  let tree = state.render();
  let toggle = find(tree, (element) => element.props?.['aria-expanded'] !== undefined);
  assert.equal(toggle.props['aria-expanded'], false);
  let panel = find(tree, (element) => element.props?.id === toggle.props['aria-controls']);
  assert.equal(panel.props.hidden, true);
  let html = renderToStaticMarkup(tree);
  assert.match(html, /Lọc thêm.*\(2\)/s);
  assert.match(html, /3.*bộ lọc/s);
  assert.match(html, /BIN-1/);
  toggle.props.onClick();
  tree = state.render();
  toggle = find(tree, (element) => element.props?.['aria-expanded'] !== undefined);
  panel = find(tree, (element) => element.props?.id === toggle.props['aria-controls']);
  assert.equal(toggle.props['aria-expanded'], true);
  assert.equal(panel.props.hidden, false);
  find(tree, (element) => element.props?.['aria-label'] === 'Xoá lọc').props.onClick();
  assert.deepEqual(changes, [
    ['query', ''],
    ['status', ''],
    ['bin', ''],
  ]);
});

test('date ranges retain accessible labels and reciprocal date bounds, clear delegates date state to its owner', () => {
  const html = renderToStaticMarkup(
    createElement(DateRangeFilter, {
      label: 'Ngày tạo',
      from: '2026-10-01',
      to: '2026-10-08',
      onFromChange() {},
      onToChange() {},
    })
  );
  for (const phrase of [
    '<fieldset',
    '<legend',
    'Ngày tạo',
    'Từ ngày',
    'Đến ngày',
    'max="2026-10-08"',
    'min="2026-10-01"',
  ])
    assert.ok(html.includes(phrase), phrase);
  let cleared = false;
  const state = rig(
    () =>
      FilterBar({
        hideSearch: true,
        query: '',
        onQueryChange() {
          throw new Error('Must delegate');
        },
        onClear() {
          cleared = true;
        },
        placeholder: '',
        resultCount: 0,
      }),
    false
  );
  const tree = state.render();
  find(tree, (element) => element.props?.['aria-label'] === 'Xoá lọc').props.onClick();
  assert.equal(cleared, true);
  assert.doesNotMatch(renderToStaticMarkup(tree), /placeholder=|Lọc thêm/);
});

function renderNavigation(pathname, compact = false) {
  useAuthStore.getState().setSession({
    user: {
      id: 'navigation-reader',
      name: 'Reader',
      email: 'reader@example.com',
      assignments: [
        {
          role: 'VIEWER',
          warehouseId: '2',
          warehouse: 'Kho 2',
          permissions: [PERMISSION.REPORT.READ],
        },
      ],
    },
    accessToken: 'test',
    refreshToken: 'test',
  });
  const snapshot = mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, get) => get());
  try {
    return renderToStaticMarkup(
      createElement(
        PathnameContext.Provider,
        { value: pathname },
        createElement(WmsSessionProvider, null, createElement(NavLinks, { compact }))
      )
    );
  } finally {
    snapshot.mock.restore();
  }
}

test('sidebar expands the active group with nested permitted links rather than page tabs', () => {
  const html = renderNavigation(ROUTES.LEDGER);
  assert.match(html, /<button[^>]*aria-expanded="true"[^>]*aria-controls=/);
  assert.match(html, /<a(?=[^>]*href="\/admin\/ledger")(?=[^>]*aria-current="page")/);
  assert.match(html, /href="\/admin\/reports"/);
  assert.doesNotMatch(html, /href="\/admin\/inventory"|Quản trị|role="tab"/);
});

test('collapsed sidebar exposes labelled group menus without nested buttons or invisible page tabs', () => {
  const html = renderNavigation(ROUTES.LEDGER, true);
  assert.match(html, /title="Tồn kho"/);
  assert.match(html, /aria-haspopup="menu"/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /role="tab"|<button[^>]*>[^<]*<button/);
});

test('inline filters expose every criterion without an expandable panel and preserve clear behavior', () => {
  let cleared = false;
  const tree = rig(
    () =>
      FilterBar({
        inlineFilters: true,
        hideSearch: true,
        query: '',
        onQueryChange() {},
        placeholder: '',
        resultCount: 3,
        onClear() {
          cleared = true;
        },
        selects: [
          {
            label: 'Trạng thái',
            value: '',
            options: [{ value: '', label: 'Tất cả trạng thái' }],
            onChange() {},
          },
          {
            label: 'Phạm vi kiểm kê',
            value: 'BIN-1',
            options: [
              { value: '', label: 'Tất cả vị trí' },
              { value: 'BIN-1', label: 'BIN-1' },
            ],
            onChange() {},
          },
        ],
        additionalActiveCount: 1,
        children: createElement(DateRangeFilter, {
          compact: true,
          label: 'Ngày tạo',
          from: '2026-10-01',
          to: '2026-10-08',
          onFromChange() {},
          onToChange() {},
        }),
      }),
    false
  ).render();
  const html = renderToStaticMarkup(tree);
  for (const value of [
    'Tất cả trạng thái',
    'BIN-1',
    'Ngày tạo',
    'Từ ngày',
    'Đến ngày',
    '2026-10-01',
    '2026-10-08',
  ])
    assert.ok(html.includes(value), value);
  assert.doesNotMatch(html, /Lọc thêm/);
  assert.equal(
    elements(tree).some((item) => item.props?.hidden),
    false
  );
  find(tree, (item) => item.props?.['aria-label'] === 'Xoá lọc').props.onClick();
  assert.equal(cleared, true);
});
