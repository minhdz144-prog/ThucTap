import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginSchema } from '@/features/auth/login/schemas/login.schemas';
import { grnDraftSchema } from '@/features/inbound/schemas/inbound';
import { getBarcodeFormatError, skuSchema } from '@/features/master-data/schemas/master-data';
import { roleFormSchema, userSchema } from '@/features/users/schemas/users';
import { validateSchema } from '@/lib/validation/validation.package';

test('login preserves required fields and field error mapping', () => {
  assert.equal(
    loginSchema.safeParse({ email: 'user@example.com', password: 'secret123' }).success,
    true
  );
  const invalid = validateSchema(loginSchema, { email: 'invalid', password: '' });
  assert.equal(invalid.success, false);
  assert.ok(invalid.fieldErrors.email);
  assert.ok(invalid.fieldErrors.password);
});

test('receipt validates quantities, selected IDs, dates and at least one line', () => {
  const item = {
    skuId: '1',
    uomId: '2',
    expectedQuantity: '12.25',
    lotNo: 'LOT',
    manufacturedAt: '2026-10-01',
    expiryDate: '2026-10-02',
    note: '',
  };
  const receipt = {
    supplierId: '1',
    warehouseId: '2',
    receiptNo: ' GRN-1 ',
    note: '',
    items: [item],
  };
  assert.equal(grnDraftSchema.parse(receipt).receiptNo, 'GRN-1');
  for (const expectedQuantity of ['0', '-1', 'Infinity', '1.23456']) {
    assert.equal(
      grnDraftSchema.safeParse({ ...receipt, items: [{ ...item, expectedQuantity }] }).success,
      false
    );
  }
  assert.equal(grnDraftSchema.safeParse({ ...receipt, warehouseId: '0' }).success, false);
  assert.equal(grnDraftSchema.safeParse({ ...receipt, items: [] }).success, false);
  assert.equal(
    grnDraftSchema.safeParse({ ...receipt, items: [{ ...item, expiryDate: '2026-09-30' }] })
      .success,
    false
  );
});

test('barcode format and checksum rules remain unchanged', () => {
  assert.equal(getBarcodeFormatError('4006381333931', 'EAN13'), null);
  assert.ok(getBarcodeFormatError('4006381333932', 'EAN13'));
  assert.ok(getBarcodeFormatError('123', 'EAN13'));
  assert.equal(getBarcodeFormatError('SKU-001', 'CODE128'), null);
  assert.ok(getBarcodeFormatError('Nông sản', 'CODE128'));
  assert.equal(getBarcodeFormatError('Nông sản', 'QR'), null);
  assert.ok(getBarcodeFormatError('SKU\n001', 'QR'));
});

test('SKU shelf life accepts an empty value or a positive integer only', () => {
  const sku = {
    skuCode: 'SKU-001',
    name: 'Thanh long',
    imageUrl: '',
    categoryId: '',
    uomId: '',
    status: 'ACTIVE',
    shelfLife: '',
    isLotTracked: true,
    isExpiryTracked: true,
  };
  for (const shelfLife of ['', '1', '30']) {
    assert.equal(skuSchema.safeParse({ ...sku, shelfLife }).success, true);
  }
  for (const shelfLife of ['0', '-1', '2.5', 'NaN', 'Infinity']) {
    assert.equal(skuSchema.safeParse({ ...sku, shelfLife }).success, false);
  }
});

test('user and role validation retain normalization and permission uniqueness', () => {
  const user = {
    name: ' User ',
    email: ' user@example.com ',
    password: 'secret123',
    role: 'ADMIN',
    warehouseId: '',
  };
  assert.equal(userSchema.parse(user).name, 'User');
  assert.equal(userSchema.safeParse({ ...user, password: 'short' }).success, false);
  const role = {
    code: ' wh_manager ',
    name: ' Quản lý ',
    description: '',
    isActive: true,
    permissionCodes: ['USER.READ'],
  };
  assert.equal(roleFormSchema.parse(role).code, 'WH_MANAGER');
  assert.equal(
    roleFormSchema.safeParse({ ...role, permissionCodes: ['USER.READ', 'USER.READ'] }).success,
    false
  );
});

test('SKU capacity dimensions accept missing metadata but reject zero, negatives and unsupported precision', () => {
  const sku = {
    skuCode: 'SKU-CAP',
    name: 'Capacity SKU',
    imageUrl: '',
    categoryId: '',
    uomId: '1',
    status: 'ACTIVE',
    shelfLife: '',
    isLotTracked: true,
    isExpiryTracked: true,
  };
  for (const field of ['weightPerBaseUnit', 'volumePerBaseUnit']) {
    for (const value of ['', '1', '0.000001', '12.5'])
      assert.equal(skuSchema.safeParse({ ...sku, [field]: value }).success, true);
    for (const value of ['0', '-1', 'NaN', 'Infinity', '0.0000001', '1000000000000'])
      assert.equal(skuSchema.safeParse({ ...sku, [field]: value }).success, false);
  }
});
