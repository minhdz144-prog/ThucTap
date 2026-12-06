import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  PERMISSION,
  PERMISSION_CODES,
  PERMISSION_MODULE,
  RECORD_STATUS,
  SKU_STATUS,
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_GROUPS,
  LOCATION_TYPE,
  LOCATION_PURPOSE,
  LOCATION_CHILD_TYPE,
  BARCODE_TYPE,
  EMPTY_SKU,
  EMPTY_SUPPLIER,
} from '@/constants';
import { skuSchema, barcodeSchema } from '@/features/master-data/schemas/master-data';
import { supplierSchema, priceSchema } from '@/features/suppliers/schemas/suppliers';
import { locationFormSchema } from '@/features/locations/schemas/warehouse-location';

const root = fileURLToPath(new URL('../', import.meta.url));
function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`;
    return entry.isDirectory() ? sourceFiles(path) : /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test('permission codes are unique, follow module/action contracts and preserve existing action codes', () => {
  assert.equal(PERMISSION_CODES.length, new Set(PERMISSION_CODES).size);
  for (const [module, actions] of Object.entries(PERMISSION)) {
    assert.equal(PERMISSION_MODULE[module], module);
    for (const [action, code] of Object.entries(actions)) assert.equal(code, `${module}.${action}`);
  }
  assert.equal(PERMISSION.INBOUND.RECEIVE, 'INBOUND.RECEIVE');
  assert.equal(PERMISSION.OUTBOUND.PICK, 'OUTBOUND.PICK');
  assert.equal(PERMISSION.USER.UPDATE, 'USER.UPDATE');
});

test('shared enum definitions drive validators, labels and order action groups', () => {
  assert.deepEqual(skuSchema.shape.status.options, Object.values(SKU_STATUS));
  assert.deepEqual(supplierSchema.shape.status.options, Object.values(RECORD_STATUS));
  assert.deepEqual(priceSchema.shape.status.options, Object.values(RECORD_STATUS));
  assert.deepEqual(barcodeSchema.shape.barcodeType.options, Object.values(BARCODE_TYPE));
  assert.deepEqual(locationFormSchema.shape.purpose.options, Object.values(LOCATION_PURPOSE));
  assert.deepEqual(Object.keys(ORDER_STATUS_LABELS).sort(), Object.values(ORDER_STATUS).sort());
  for (const statuses of Object.values(ORDER_STATUS_GROUPS)) {
    for (const status of statuses) assert.ok(Object.values(ORDER_STATUS).includes(status));
  }
  assert.equal(LOCATION_CHILD_TYPE[LOCATION_TYPE.ZONE], LOCATION_TYPE.AISLE);
  assert.equal(LOCATION_CHILD_TYPE[LOCATION_TYPE.RACK], LOCATION_TYPE.BIN);
  assert.equal(EMPTY_SKU.status, SKU_STATUS.ACTIVE);
  assert.equal(EMPTY_SUPPLIER.status, RECORD_STATUS.ACTIVE);
  assert.equal(skuSchema.shape.status.safeParse('NOT_A_STATUS').success, false);
});

test('frontend features use centralized permission codes and workflow enums', () => {
  const knownEnums = new Set([
    ...PERMISSION_CODES,
    ...Object.values(RECORD_STATUS),
    ...Object.values(SKU_STATUS),
    ...Object.values(ORDER_STATUS),
    ...Object.values(LOCATION_TYPE),
    ...Object.values(LOCATION_PURPOSE),
    ...Object.values(BARCODE_TYPE),
    'REQUESTED',
    'IN_PROGRESS',
    'COMPLETED',
    'CONFIRMED',
    'RELEASED',
    'SHORT_SHIP',
    'SUBSTITUTION',
    'BACKORDER',
  ]);
  const violations = [];
  for (const dir of ['app', 'components', 'features', 'hooks', 'lib', 'stores', 'types']) {
    for (const path of sourceFiles(`${root}${dir}`)) {
      const source = ts.createSourceFile(
        path,
        readFileSync(path, 'utf8'),
        ts.ScriptTarget.Latest,
        true
      );
      function visit(node) {
        if (ts.isStringLiteral(node) && knownEnums.has(node.text)) {
          // SKU headings and other translated labels are content, not enum values.
          violations.push(
            `${path.slice(root.length)}:${source.getLineAndCharacterOfPosition(node.pos).line + 1} ${node.text}`
          );
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
    }
  }
  assert.deepEqual(
    violations,
    [],
    `Use @/constants instead of literals:\n${violations.join('\n')}`
  );
});
