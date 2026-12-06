import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button, IconButton } from '@/components/ui/button';
import { DateTimeInput } from '@/components/ui/datetime-input';
import {
  CheckboxField,
  PositiveIntegerField,
  SelectField,
  TextField,
} from '@/components/ui/fields';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const render = (Component, props, children) =>
  renderToStaticMarkup(createElement(Component, props, children));

test('empty and loading tables keep column headers and a named refresh action without stale rows', () => {
  const props = {
    title: 'Danh sách phiếu',
    onRefresh() {},
    getKey: (item) => item.id,
    columns: [{ id: 'code', header: 'Mã phiếu', render: (item) => item.code }],
    renderMobile: (item) => item.code,
    emptyText: 'Chưa có phiếu.',
  };
  const empty = render(DataTable, { ...props, items: [] });
  assert.match(empty, /<table[^>]*aria-label="Danh sách phiếu"/);
  assert.match(empty, /<th[^>]*scope="col"[^>]*>Mã phiếu<\/th>/);
  assert.match(empty, /colSpan="2"/);
  assert.match(empty, /Chưa có phiếu\./);
  assert.match(empty, /aria-label="Tải lại danh sách phiếu"/);
  const loading = render(DataTable, { ...props, items: [{ id: 1, code: 'STALE-ROW' }], loading: true });
  assert.match(loading, /aria-busy="true"/);
  assert.match(loading, /Mã phiếu/);
  assert.match(loading, /Đang tải dữ liệu/);
  assert.doesNotMatch(loading, /STALE-ROW/);
  assert.match(loading, /<button[^>]*aria-label="Tải lại danh sách phiếu"[^>]*disabled=""/);
});

test('populated tables preserve page row numbers, native actions and pagination', () => {
  const markup = render(DataTable, {
    items: [{ id: 11, code: 'GRN-11' }],
    columns: [{ id: 'code', header: 'Mã phiếu', render: (item) => item.code }],
    getKey: (item) => item.id,
    renderMobile: (item) => createElement(Button, { variant: 'outline' }, item.code),
    pagination: { total: 11, page: 2, pageSize: 10, onPageChange() {}, onPageSizeChange() {} },
  });
  assert.match(markup, /#11/);
  assert.match(markup, /GRN-11/);
  assert.match(markup, /Số dòng mỗi trang/);
  assert.match(markup, /type="button"/);
  assert.doesNotMatch(markup, /Không có dữ liệu phù hợp/);
});

test('text fields retain numeric constraints, labels and accessibility attributes', () => {
  const markup = render(TextField, {
    label: 'Giá nhập',
    value: '12.25',
    onValueChange() {},
    type: 'number',
    required: true,
    min: 0,
    step: '0.0001',
    max: 100,
    name: 'purchasePrice',
    'aria-describedby': 'price-help',
  });
  assert.match(markup, /^<label[^>]*>Giá nhập/);
  for (const attribute of [
    'type="number"',
    'required=""',
    'min="0"',
    'max="100"',
    'step="0.0001"',
    'name="purchasePrice"',
    'value="12.25"',
    'aria-describedby="price-help"',
  ]) {
    assert.ok(markup.includes(attribute), attribute);
  }
});

test('positive integer fields expose integer constraints and invalid values', () => {
  const validMarkup = render(PositiveIntegerField, {
    label: 'Số lượng',
    required: true,
    value: '12',
    onValueChange() {},
  });
  for (const attribute of [
    'type="number"',
    'min="1"',
    'step="1"',
    'inputMode="numeric"',
    'required=""',
  ]) {
    assert.ok(validMarkup.includes(attribute), attribute);
  }
  assert.doesNotMatch(validMarkup, /role="alert"/);

  const invalidMarkup = render(PositiveIntegerField, {
    label: 'Số lượng',
    value: '2.5',
    onValueChange() {},
    errorMessage: 'Chỉ nhập số nguyên dương.',
  });
  assert.match(invalidMarkup, /aria-invalid="true"/);
  assert.match(invalidMarkup, /role="alert"/);
  assert.match(invalidMarkup, /Chỉ nhập số nguyên dương\./);
});

test('disabled fields keep the required mark and do not block native form validation', () => {
  for (const Component of [TextField, SelectField]) {
    const markup = render(Component, {
      label: 'Mã',
      required: true,
      disabled: true,
      value: 'SKU-1',
      onValueChange() {},
      ...(Component === SelectField ? { options: [{ value: 'SKU-1', label: 'Nông sản' }] } : {}),
    });
    assert.match(markup, /aria-hidden="true"[^>]*>\*<\/span>/);
    assert.match(markup, /disabled=""/);
    assert.doesNotMatch(markup, / required=""/);
  }
});

test('select fields use the shared dropdown trigger and preserve the selected value', () => {
  const markup = render(SelectField, {
    label: 'Kho',
    value: 'WH-1',
    onValueChange() {},
    required: true,
    name: 'warehouseId',
    placeholder: 'Chọn kho',
    options: [
      { value: 'WH-1', label: 'Kho 1' },
      { value: 'WH-2', label: 'Kho 2', disabled: true },
    ],
  });
  assert.doesNotMatch(markup, /<select/);
  assert.match(markup, /data-slot="dropdown-menu-trigger"/);
  assert.match(markup, /aria-label="Kho"/);
  assert.match(markup, /Kho 1/);
  assert.match(markup, /name="warehouseId"/);
  assert.match(markup, /aria-hidden="true"[^>]*>\*<\/span>/);

  const placeholderMarkup = render(SelectField, {
    label: 'Kho',
    value: '',
    placeholder: 'Chọn kho',
    onValueChange() {},
    options: [{ value: 'WH-1', label: 'Kho 1' }],
  });
  assert.match(placeholderMarkup, /text-\[#9AA49E\]/);
  assert.match(placeholderMarkup, />Chọn kho<\/span>/);
});

test('date and time controls keep native strings and bounds without timezone conversion', () => {
  for (const [type, value, min, max] of [
    ['date', '2026-10-06', '2026-10-01', '2026-10-31'],
    ['datetime-local', '2026-10-06T09:30', '2026-10-01T00:00', '2026-10-31T23:59'],
    ['time', '09:30', '08:00', '17:00'],
  ]) {
    const markup = render(DateTimeInput, { type, value, min, max, onChange() {} });
    for (const [name, expected] of Object.entries({ type, value, min, max })) {
      assert.ok(markup.includes(`${name}="${expected}"`));
    }
  }
  assert.match(render(DateTimeInput, {}), /type="datetime-local"/);
});

test('native button types, accessible icon names and checked state are preserved', () => {
  assert.match(render(Button, {}, 'Thêm dòng'), /type="button"/);
  assert.match(render(Button, { type: 'submit', disabled: true }, 'Lưu'), /type="submit"/);
  assert.match(render(Button, { type: 'reset' }, 'Đặt lại'), /type="reset"/);
  assert.match(render(Button, { type: 'button', variant: 'outline' }, 'Hủy'), /type="button"/);
  assert.match(
    render(IconButton, { 'aria-label': 'Chỉnh sửa SKU', disabled: true }, 'Sửa'),
    /aria-label="Chỉnh sửa SKU"/
  );
  const checkbox = render(CheckboxField, {
    label: 'Theo dõi theo lô',
    checked: true,
    name: 'isLotTracked',
    onCheckedChange() {},
  });
  assert.match(checkbox, /type="checkbox"/);
  assert.match(checkbox, /checked=""/);
  assert.match(checkbox, /name="isLotTracked"/);
});

test('shared icon buttons compose with dropdown triggers without nested buttons or lost semantics', () => {
  const markup = renderToStaticMarkup(
    createElement(
      DropdownMenu,
      {},
      createElement(
        DropdownMenuTrigger,
        { asChild: true },
        createElement(IconButton, { 'aria-label': 'Tài khoản', disabled: true }, 'A')
      )
    )
  );
  assert.equal((markup.match(/<button\b/g) ?? []).length, 1);
  for (const attribute of [
    'type="button"',
    'disabled=""',
    'aria-label="Tài khoản"',
    'aria-haspopup="menu"',
    'aria-expanded="false"',
    'data-slot="dropdown-menu-trigger"',
  ]) {
    assert.ok(markup.includes(attribute), attribute);
  }
});

test('file inputs and semantic cards retain native attributes', () => {
  const file = render(Input, { type: 'file', accept: '.xlsx', multiple: true, disabled: true });
  assert.match(file, /type="file"/);
  assert.match(file, /accept="\.xlsx"/);
  assert.match(file, /multiple=""/);
  assert.match(file, /disabled=""/);
  assert.match(
    render(Card, { as: 'section', 'aria-label': 'Thông tin phiếu', className: 'rounded-xl' }),
    /^<section[^>]*aria-label="Thông tin phiếu"/
  );
});

test('shared cards preserve form submission, disabled fieldsets and disclosure semantics', () => {
  const onSubmit = () => {};
  const form = Card({
    as: 'form',
    onSubmit,
    children: createElement(
      Card,
      { as: 'fieldset', disabled: true },
      createElement('legend', null, 'Dòng hàng'),
      createElement(Input, { name: 'quantity', type: 'number' })
    ),
  });
  assert.equal(form.type, 'form');
  assert.equal(form.props.onSubmit, onSubmit);
  const markup = renderToStaticMarkup(form);
  assert.match(markup, /^<form\b/);
  assert.match(markup, /<fieldset[^>]*disabled=""/);
  assert.match(markup, /<legend>Dòng hàng<\/legend>/);
  assert.match(markup, /name="quantity"/);

  const disclosure = render(
    Card,
    { as: 'details', open: true },
    createElement('summary', null, 'Ghi chú')
  );
  assert.match(disclosure, /^<details[^>]*open=""/);
  assert.match(disclosure, /<summary>Ghi chú<\/summary>/);
  assert.match(render(Card, { as: 'p', role: 'alert' }, 'Không có quyền'), /^<p[^>]*role="alert"/);
});
