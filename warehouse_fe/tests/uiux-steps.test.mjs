import './storage.mjs';
import '@/lib/i18n';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { rig } from './helpers/wms-rig.mjs';
import { SteppedForm, FormStep } from '@/components/ui/form-steps';
import { stepValidation, canVisitStep } from '@/lib/form-steps';
import { visibleTableColumns } from '@/lib/table-columns';
import { DataTable } from '@/components/ui/data-table';
import { LocationTypeIcon } from '@/components/common/location-type-icon';
import { LOCATION_TYPE, LOCATION_PURPOSE, LOCATION_PURPOSE_LABELS } from '@/constants';
import { outboundDraftSchema } from '@/features/outbound/schemas/outbound.schema';

function descendants(node) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...[node.props?.children].flat(Infinity).flatMap(descendants)];
}
function form(tree) {
  return tree.props.children;
}
function next(tree) {
  form(tree).props.onSubmit({ preventDefault() {} });
}
function active(tree) {
  return descendants(tree).find((n) => n.props?.['aria-current'] === 'step');
}

// No browser is needed for step state; browser QA separately checks native required fields.
globalThis.requestAnimationFrame ??= (callback) => {
  callback();
  return 0;
};

test('wizard retains fields, prevents early submission, and revisits an invalidated earlier step', () => {
  let submissions = 0;
  let name = 'Kho A';
  const props = {
    steps: [
      { title: 'Kho', valid: true },
      { title: 'Hàng', valid: false, error: 'Chọn mặt hàng.' },
      { title: 'Kiểm tra', valid: true },
    ],
    footer: createElement('button', { type: 'submit' }, 'Lưu'),
    children: createElement(
      FormStep,
      { index: 0 },
      createElement('input', { value: name, readOnly: true })
    ),
    onSubmit() {
      submissions++;
    },
  };
  const h = rig(() => SteppedForm(props), false);
  let tree = h.render();
  next(tree);
  tree = h.render();
  assert.equal(active(tree).props.children.at(-1).props.children, 'Hàng');
  assert.equal(submissions, 0);
  next(tree);
  tree = h.render();
  assert.equal(active(tree).props.children.at(-1).props.children, 'Hàng');
  assert.ok(descendants(tree).some((n) => n.props?.role === 'alert'));
  props.steps[1].valid = true;
  next(h.render());
  tree = h.render();
  assert.equal(active(tree).props.children.at(-1).props.children, 'Kiểm tra');
  assert.equal(name, 'Kho A');
  props.steps[0].valid = false;
  next(h.render());
  tree = h.render();
  assert.equal(active(tree).props.children.at(-1).props.children, 'Kho');
  assert.equal(submissions, 0);
  props.steps[0].valid = true;
  next(h.render());
  next(h.render());
  next(h.render());
  assert.equal(submissions, 1);
  assert.equal(name, 'Kho A');
});

test('busy wizard blocks both navigation and submission, and green checks remain on completed revisited steps', () => {
  let submissions = 0;
  const props = {
    steps: [
      { title: 'Một', valid: true },
      { title: 'Hai', valid: true },
      { title: 'Ba', valid: true },
    ],
    footer: null,
    children: null,
    onSubmit() {
      submissions++;
    },
  };
  const h = rig(() => SteppedForm(props), false);
  next(h.render());
  next(h.render());
  let tree = h.render();
  descendants(tree)
    .find((n) => n.type === 'button' && n.props.children?.at?.(-1)?.props?.children === 'Một')
    .props.onClick();
  tree = h.render();
  assert.equal(
    descendants(tree).filter((n) => n.props?.['aria-label'] === 'Đã điền hợp lệ').length,
    3
  );
  props.busy = true;
  tree = h.render();
  next(tree);
  assert.equal(submissions, 0);
  assert.ok(
    descendants(tree)
      .filter((n) => n.type === 'button')
      .every((n) => n.props.disabled)
  );
});

test('step checks use the real schema, including decimal and deadline errors, and block skipped invalid steps', () => {
  const parsed = outboundDraftSchema.safeParse({
    orderNo: 'ORD',
    customerName: 'Khách',
    customerPhone: '',
    shippingAddress: 'Địa chỉ',
    deliveryDate: '',
    pickingDueAt: '',
    minimumShelfLifeDays: '2',
    note: '',
    items: [{ skuId: '1', quantity: '1.00001', unitPrice: '0' }],
  });
  assert.equal(stepValidation(parsed, ['customerName', 'shippingAddress', 'orderNo']).valid, true);
  assert.equal(stepValidation(parsed, ['items']).valid, false);
  const steps = [
    { title: 'Kho', valid: true },
    { title: 'Hàng', valid: false },
    { title: 'Lưu', valid: true },
  ];
  assert.equal(canVisitStep(steps, 1), true);
  assert.equal(canVisitStep(steps, 2), false);
  assert.equal(canVisitStep(steps, -1), false);
  assert.equal(canVisitStep(steps, 3), false);
  assert.equal(stepValidation({ success: true }, ['items'], 'Lô bắt buộc.').valid, false);
});

test('table prioritizes frequent fields, keeps actions, and exposes details instead of all headers', () => {
  const columns = ['code', 'name', 'category', 'note', 'quantity', 'expiry', 'action'].map(
    (id) => ({
      id,
      header: id === 'action' ? 'Thao tác' : id,
      render: (row) => row[id],
      priority: ['quantity', 'expiry'].includes(id) ? 2 : 0,
      detailOnly: ['category', 'note'].includes(id),
    })
  );
  assert.deepEqual(
    visibleTableColumns(columns).map((c) => c.id),
    ['code', 'name', 'quantity', 'expiry', 'action']
  );
  const row = Object.fromEntries(columns.map((c) => [c.id, c.id]));
  const html = renderToStaticMarkup(
    createElement(DataTable, {
      items: [row],
      columns,
      getKey: () => '1',
      renderMobile: () => 'Tóm tắt',
    })
  );
  assert.match(html, /Xem chi tiết/);
  assert.doesNotMatch(html, />category<|>note</);
  assert.match(html, /table-fixed/);
  assert.match(html, /overflow-y-auto/);
  assert.doesNotMatch(html, /overflow-x-auto/);
});

test('location hierarchy has a distinct icon for each level and readable purpose labels', () => {
  const icons = Object.values(LOCATION_TYPE).map((type) =>
    renderToStaticMarkup(createElement(LocationTypeIcon, { type }))
  );
  assert.equal(new Set(icons).size, 4);
  assert.ok(icons.every((html) => html.includes('aria-hidden="true"')));
  assert.equal(LOCATION_PURPOSE_LABELS[LOCATION_PURPOSE.DAMAGED], 'Khu hàng dập nát / phế phẩm');
});

test('customer shelf-life choices accept 0–365, default blank product choices to two, and reject other values', () => {
  const draft = {
    orderNo: 'ORD',
    customerName: 'Khách',
    customerPhone: '',
    shippingAddress: 'Địa chỉ',
    deliveryDate: '',
    pickingDueAt: '',
    minimumShelfLifeDays: '',
    note: '',
    items: [{ skuId: '1', quantity: '1', unitPrice: '0' }],
  };
  for (const days of ['0', '1', '2', '365', '', ' ', undefined]) {
    const result = outboundDraftSchema.parse({
      ...draft,
      items: [{ ...draft.items[0], minimumShelfLifeDays: days }],
    });
    assert.equal(result.minimumShelfLifeDays, 2);
    assert.equal(result.items[0].minimumShelfLifeDays, days?.trim() ? Number(days) : 2);
  }
  for (const days of ['-1', '366', '1.5', 'abc']) {
    assert.equal(
      outboundDraftSchema.safeParse({
        ...draft,
        items: [{ ...draft.items[0], minimumShelfLifeDays: days }],
      }).success,
      false
    );
  }
});

test('a short table with a long description still offers the complete text without horizontal scrolling', () => {
  const row = { id: '1', name: 'Nhóm hàng', description: 'Ghi chú rất dài '.repeat(100) };
  const columns = [
    { id: 'name', header: 'Tên', render: (r) => r.name },
    { id: 'description', header: 'Mô tả', render: (r) => r.description },
  ];
  const props = { items: [row], columns, getKey: (r) => r.id, renderMobile: (r) => r.name };
  assert.match(renderToStaticMarkup(createElement(DataTable, props)), /Xem chi tiết/);
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(DataTable, { ...props, detailsProvided: true })),
    /Xem chi tiết dòng/
  );
});
