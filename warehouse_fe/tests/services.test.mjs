import './storage.mjs';
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { apiClient } from '@/lib/api-client';
import { authApi } from '@/features/auth/login/services/auth.service';
import { inboundService } from '@/features/inbound/services/inbound.service';
import { inventoryService } from '@/features/inventory/services/inventory.service';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import { supplierService } from '@/features/suppliers/services/supplier.service';
import { userManagementService } from '@/features/users/services/user-management.service';
import { warehouseWorkflowService } from '@/features/warehouse-workflows/services/warehouse-workflow.service';
import { warehouseLocationService } from '@/features/locations/services/warehouse-location.service';

test('service methods preserve endpoints, HTTP methods, request bodies and response unwrapping', async (t) => {
  const payload = { name: 'Test', warehouseId: 2 };
  const credentials = { email: 'test@example.com', password: 'test-password' };
  const cases = [
    [() => authApi.login(credentials), 'post', ['/auth/login', credentials]],
    [() => authApi.profile(), 'get', ['/auth/me']],
    [() => authApi.workingWarehouses(), 'get', ['/auth/warehouses']],
    [() => authApi.logout(), 'post', ['/auth/logout'], 'void'],
    [() => inboundService.listReceipts(2), 'get', ['/inbound/receipts', { warehouseId: 2 }]],
    [() => inboundService.getReceipt(3, 2), 'get', ['/inbound/receipts/3', { warehouseId: 2 }]],
    [() => inboundService.createReceipt(payload), 'post', ['/inbound/receipts', payload]],
    [() => inboundService.confirmReceipt(payload), 'post', ['/inbound/receipts/confirm', payload]],
    [() => inboundService.cancelReceipt(payload), 'post', ['/inbound/receipts/cancel', payload]],
    [
      () => inboundService.getReceiptOptions(3),
      'get',
      ['/inbound/receipt-options', { supplierId: 3 }],
    ],
    [() => inboundService.getSupplierOptions(), 'get', ['/inbound/supplier-options']],
    [() => inboundService.getWarehouseOptions(), 'get', ['/inbound/warehouse-options']],
    [() => inboundService.getOpeningWarehouses(), 'get', ['/inbound/opening-stock/warehouses']],
    [() => inboundService.importOpeningStock(payload), 'post', ['/inbound/opening-stock', payload]],
    [
      () => masterDataService.getSkus({ keyword: 'sku' }),
      'get',
      ['/master-data/skus', { keyword: 'sku' }],
    ],
    [() => masterDataService.getCategories(), 'get', ['/master-data/categories']],
    [() => masterDataService.getUoms(), 'get', ['/master-data/uoms']],
    [() => masterDataService.createCategory(payload), 'post', ['/master-data/categories', payload]],
    [
      () => masterDataService.updateCategory(3, payload),
      'put',
      ['/master-data/categories/3', payload],
    ],
    [() => masterDataService.deactivateCategory(3), 'delete', ['/master-data/categories/3']],
    [() => masterDataService.createUom(payload), 'post', ['/master-data/uoms', payload]],
    [() => masterDataService.updateUom(3, payload), 'put', ['/master-data/uoms/3', payload]],
    [() => masterDataService.deactivateUom(3), 'delete', ['/master-data/uoms/3']],
    [() => masterDataService.createSku(payload), 'post', ['/master-data/skus', payload]],
    [() => masterDataService.updateSku(3, payload), 'put', ['/master-data/skus/3', payload]],
    [() => masterDataService.createBarcode(payload), 'post', ['/master-data/barcodes', payload]],
    [() => masterDataService.getBarcodeTargets(), 'get', ['/master-data/barcode-targets']],
    [
      () => supplierService.getSuppliers(''),
      'get',
      ['/master-data/suppliers', { keyword: undefined }],
    ],
    [
      () => supplierService.getSuppliers('test'),
      'get',
      ['/master-data/suppliers', { keyword: 'test' }],
    ],
    [() => supplierService.getSupplier(3), 'get', ['/master-data/suppliers/3']],
    [() => supplierService.createSupplier(payload), 'post', ['/master-data/suppliers', payload]],
    [
      () => supplierService.updateSupplier(3, payload),
      'put',
      ['/master-data/suppliers/3', payload],
    ],
    [() => supplierService.deactivateSupplier(3), 'delete', ['/master-data/suppliers/3']],
    [
      () => supplierService.getSkuSuppliers({ includeInactive: true }),
      'get',
      ['/master-data/sku-suppliers', { includeInactive: true }],
    ],
    [() => supplierService.getSkuSupplier(3), 'get', ['/master-data/sku-suppliers/3']],
    [() => supplierService.linkSku(payload), 'post', ['/master-data/sku-suppliers', payload]],
    [
      () => supplierService.updateSkuSupplier(3, payload),
      'put',
      ['/master-data/sku-suppliers/3', payload],
    ],
    [() => supplierService.deactivateSkuSupplier(3), 'delete', ['/master-data/sku-suppliers/3']],
    [
      () => userManagementService.getUsers({ page: 1, pageSize: 10 }),
      'get',
      ['/users', { page: 1, pageSize: 10 }],
      'raw',
    ],
    [() => userManagementService.getRoles(), 'get', ['/roles']],
    [() => userManagementService.getPermissions(), 'get', ['/roles/permissions']],
    [() => userManagementService.createRole(payload), 'post', ['/roles', payload]],
    [
      () => userManagementService.updateRole('role-1', payload),
      'patch',
      ['/roles/role-1', payload],
    ],
    [
      () => userManagementService.updateRolePermissions('role-1', ['USER.READ']),
      'put',
      ['/roles/role-1/permissions', { permissionCodes: ['USER.READ'] }],
    ],
    [() => userManagementService.getWarehouses(), 'get', ['/master-data/warehouses']],
    [() => userManagementService.createUser(payload), 'post', ['/users', payload]],
    [
      () => userManagementService.assignRole('user-1', payload),
      'post',
      ['/users/user-1/roles', payload],
    ],
    [
      () => userManagementService.revokeRole('user-1', 'assignment-1'),
      'delete',
      ['/users/user-1/roles/assignment-1'],
      'void',
    ],
    [() => warehouseLocationService.getWarehouses(), 'get', ['/master-data/warehouses']],
    [() => warehouseLocationService.getLocations(), 'get', ['/master-data/locations']],
    [
      () => warehouseLocationService.getLocations(2),
      'get',
      ['/master-data/locations', { warehouseId: 2 }],
    ],
    [
      () => warehouseWorkflowService.suggestPutaway(payload),
      'post',
      ['/inbound/putaway/suggest', payload],
    ],
    [
      () => warehouseWorkflowService.confirmPutaway(payload),
      'post',
      ['/inbound/putaway/confirm', payload],
      'raw',
    ],
    [
      () =>
        warehouseWorkflowService.createTransfer({
          warehouseId: 2,
          fromLocationId: 4,
          toLocationId: 5,
          skuId: 3,
          lotNo: 'L1',
          quantity: 1,
          transferNo: 'TR-1',
          putawayNo: 'must-not-be-sent',
          note: 'Test',
        }),
      'post',
      [
        '/transfer/request',
        {
          warehouseId: 2,
          fromLocationId: 4,
          toLocationId: 5,
          skuId: 3,
          lotNo: 'L1',
          quantity: 1,
          transferNo: 'TR-1',
          note: 'Test',
        },
      ],
      'raw',
    ],
    [() => warehouseLocationService.getTree(2), 'get', ['/master-data/warehouses/2/location-tree']],
    [
      () => warehouseLocationService.createWarehouse(payload),
      'post',
      ['/master-data/warehouses', payload],
    ],
    [
      () => warehouseLocationService.updateWarehouse(2, payload),
      'put',
      ['/master-data/warehouses/2', payload],
    ],
    [
      () => warehouseLocationService.deactivateWarehouse(2),
      'delete',
      ['/master-data/warehouses/2'],
    ],
    [
      () => warehouseLocationService.createLocation(payload),
      'post',
      ['/master-data/locations', payload],
    ],
    [
      () => warehouseLocationService.updateLocation(3, payload),
      'put',
      ['/master-data/locations/3', payload],
    ],
    [() => warehouseLocationService.deactivateLocation(3), 'delete', ['/master-data/locations/3']],
  ];
  for (const [call, method, args, mode] of cases) {
    await t.test(`${method.toUpperCase()} ${args[0]}`, async () => {
      const response = {
        data: { id: 'response-marker' },
        status: 'success',
        statusCode: 200,
        message: 'ok',
      };
      const intercepted = mock.method(apiClient, method, async (...actual) => {
        assert.deepEqual(actual, args);
        return response;
      });
      try {
        assert.equal(
          await call(),
          mode === 'void' ? undefined : mode === 'raw' ? response : response.data
        );
        assert.equal(intercepted.mock.callCount(), 1);
      } finally {
        intercepted.mock.restore();
      }
    });
  }
});

test('opening-stock preview preserves multipart file and warehouse query', async () => {
  const file = new File(['fixture'], 'opening.xlsx');
  const intercepted = mock.method(apiClient, 'postForm', async (url, form) => {
    assert.equal(url, '/inbound/opening-stock/preview?warehouseId=2');
    assert.equal(form.get('file'), file);
    assert.deepEqual([...form.keys()], ['file']);
    return { data: { canImport: true } };
  });
  try {
    assert.deepEqual(await inboundService.previewOpeningStock(file, 2), { canImport: true });
  } finally {
    intercepted.mock.restore();
  }
});

test('inventory service loads every backend page for the selected warehouse', async () => {
  const intercepted = mock.method(apiClient, 'get', async (_url, params) => ({
    data: {
      items: [
        {
          id: params.page,
          warehouseId: 2,
          skuId: 3,
          locationId: 4,
          lotId: null,
          lot: null,
          qtyOnHand: '0',
          qtyReserved: '0',
          qtyAvailable: '0',
        },
      ],
      pagination: { page: params.page, pageSize: 20, total: 41, totalPages: 3 },
    },
  }));
  try {
    assert.deepEqual(
      (await inventoryService.getAll(2)).map((row) => row.id),
      ['1', '2', '3']
    );
    assert.deepEqual(
      intercepted.mock.calls.map((call) => call.arguments),
      [
        ['/inventory', { warehouseId: 2, pageSize: 20, page: 1 }],
        ['/inventory', { warehouseId: 2, pageSize: 20, page: 2 }],
        ['/inventory', { warehouseId: 2, pageSize: 20, page: 3 }],
      ]
    );
  } finally {
    intercepted.mock.restore();
  }
});

test('inventory lot options come from backend stock for the selected SKU and source location', async () => {
  const intercepted = mock.method(apiClient, 'get', async (_url, params) => ({
    data: {
      items:
        params.page === 1
          ? [
              {
                id: 11,
                warehouseId: 2,
                skuId: 3,
                locationId: 4,
                qtyOnHand: '8.5',
                qtyReserved: '0',
                lotId: 21,
                qtyAvailable: '8.5',
                lot: { id: 21, lotNo: 'LOT-21', expiryDate: '2026-12-01' },
              },
              {
                id: 12,
                warehouseId: 2,
                skuId: 3,
                locationId: 4,
                qtyOnHand: '0',
                qtyReserved: '0',
                lotId: 22,
                qtyAvailable: '0',
                lot: { id: 22, lotNo: 'LOT-22', expiryDate: null },
              },
            ]
          : [
              {
                id: 13,
                warehouseId: 2,
                skuId: 3,
                locationId: 4,
                qtyOnHand: '4',
                qtyReserved: '0',
                lotId: null,
                qtyAvailable: '4',
                lot: null,
              },
            ],
      pagination: { page: params.page, pageSize: 20, total: 3, totalPages: 2 },
    },
  }));
  try {
    assert.deepEqual(await inventoryService.getAvailableLots(2, 3, 4), [
      {
        inventoryId: '11',
        lotId: '21',
        lotNo: 'LOT-21',
        expiryDate: '2026-12-01',
        qtyAvailable: '8.5',
      },
    ]);
    assert.deepEqual(
      intercepted.mock.calls.map((call) => call.arguments),
      [
        ['/inventory', { warehouseId: 2, skuId: 3, locationId: 4, pageSize: 20, page: 1 }],
        ['/inventory', { warehouseId: 2, skuId: 3, locationId: 4, pageSize: 20, page: 2 }],
      ]
    );
  } finally {
    intercepted.mock.restore();
  }
});

test('service failures are propagated so hooks retain their existing error handling', async () => {
  const error = new Error('test network failure');
  const intercepted = mock.method(apiClient, 'get', async () => {
    throw error;
  });
  try {
    await assert.rejects(inboundService.listReceipts(2), (actual) => actual === error);
  } finally {
    intercepted.mock.restore();
  }
});
