import {
  AUTH_POLICY,
  LOCATION_PURPOSE,
  LOCATION_TYPE,
  MOVEMENT_DIRECTION,
  MOVEMENT_TYPE,
  QUERY_MODE,
  REFERENCE_TYPE,
  ROLE_CODE,
  STATUS,
  SYSTEM_ACTOR_USERNAME,
  UOM_CODE,
  UOM_TYPE,
  WEIGHT_MODE,
} from '../src/common/constant';

import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { seedPermissionCatalog } from '../src/common/database/permission-seed';

const prisma = new PrismaClient();

async function main() {
  let systemActor = await prisma.users.findFirst({
    where: {
      username: { equals: SYSTEM_ACTOR_USERNAME, mode: QUERY_MODE.INSENSITIVE },
      status: STATUS.INACTIVE,
      password_hash: null,
      is_deleted: false,
    },
    select: { id: true },
  });

  if (!systemActor) {
    const existing = await prisma.users.findFirst({
      where: {
        username: { equals: SYSTEM_ACTOR_USERNAME, mode: QUERY_MODE.INSENSITIVE },
      },
      select: { id: true },
    });

    if (existing) {
      await prisma.users.update({
        where: { id: existing.id },
        data: {
          status: STATUS.INACTIVE,
          password_hash: null,
          is_deleted: false,
          updated_by: existing.id,
        },
      });
      systemActor = existing;
    } else {
      await prisma.$executeRaw`
        INSERT INTO "public"."users"
          (id, username, email, full_name, status, is_deleted, password_hash, created_by, updated_by)
        VALUES
          (1000, ${SYSTEM_ACTOR_USERNAME}, 'system@freshlink.example', 'System audit actor',
           ${STATUS.INACTIVE}, false, NULL, 1000, 1000)
        ON CONFLICT (id) DO UPDATE SET
          username = EXCLUDED.username,
          status = ${STATUS.INACTIVE},
          password_hash = NULL,
          is_deleted = false,
          updated_by = 1000;
      `;
      systemActor = await prisma.users.findFirst({
        where: {
          username: { equals: SYSTEM_ACTOR_USERNAME, mode: QUERY_MODE.INSENSITIVE },
          status: STATUS.INACTIVE,
          password_hash: null,
          is_deleted: false,
        },
        select: { id: true },
      });
    }
  }

  if (!systemActor)
    throw new Error('SYSTEM audit actor is required before seeding');
  const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (
    seedAdminPassword &&
    seedAdminPassword.length < AUTH_POLICY.SEED_PASSWORD_MIN_LENGTH
  )
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters');
  const seedAdminHash = seedAdminPassword
    ? await bcrypt.hash(seedAdminPassword, AUTH_POLICY.BCRYPT_ROUNDS)
    : null;
  await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.actor_user_id', ${systemActor.id.toString()}, true)`;
      console.log(
        '🌱 Starting database seeding for all 5 domains (20 tables)...',
      );

      // ==========================================
      // DOMAIN A - AUTHENTICATION & RBAC
      // ==========================================
      const adminRole = await tx.roles.upsert({
        where: { code: ROLE_CODE.ADMIN },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: ROLE_CODE.ADMIN,
          name: 'System Administrator',
          description: 'Quản trị viên hệ thống kho WMS',
        },
      });

      const whManagerRole = await tx.roles.upsert({
        where: { code: ROLE_CODE.WH_MANAGER },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: ROLE_CODE.WH_MANAGER,
          name: 'Warehouse Manager',
          description: 'Quản lý kho',
        },
      });

      await tx.roles.upsert({
        where: { code: ROLE_CODE.STAFF },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: ROLE_CODE.STAFF,
          name: 'Warehouse Staff',
          description: 'Nhân viên kho',
        },
      });

      const adminUser = await tx.users.upsert({
        where: { username: 'admin' },
        update: {
          email: 'admin@freshlink.com',
          status: STATUS.ACTIVE,
          is_deleted: false,
          failed_login_count: 0,
          locked_until: null,
          ...(seedAdminHash ? { password_hash: seedAdminHash } : {}),
        },
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          username: 'admin',
          email: 'admin@freshlink.com',
          password_hash: seedAdminHash,
          full_name: 'Quản Trị Viên Hệ Thống',
          status: STATUS.ACTIVE,
          is_deleted: false,
          failed_login_count: 0,
        },
      });
      const assignment = await tx.user_roles.findFirst({
        where: {
          user_id: adminUser.id,
          role_id: adminRole.id,
          warehouse_id: null,
        },
      });
      if (!assignment)
        await tx.user_roles.create({
          data: {
            user_id: adminUser.id,
            role_id: adminRole.id,
            warehouse_id: null,
            created_by: systemActor.id,
            updated_by: systemActor.id,
          },
        });

      await seedPermissionCatalog(tx, systemActor.id, adminRole.id);

      // ==========================================
      // DOMAIN B - WAREHOUSE STRUCTURE
      // ==========================================
      const warehouse = await tx.warehouses.upsert({
        where: { code: 'WH01' },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: 'WH01',
          name: 'Kho Nông Sản TP.HCM',
          address: 'Thủ Đức, TP. Hồ Chí Minh',
          status: STATUS.ACTIVE,
        },
      });

      const warehouseAssignment = await tx.user_roles.findFirst({
        where: {
          user_id: adminUser.id,
          role_id: adminRole.id,
          warehouse_id: warehouse.id,
        },
      });
      if (!warehouseAssignment)
        await tx.user_roles.create({
          data: {
            user_id: adminUser.id,
            role_id: adminRole.id,
            warehouse_id: warehouse.id,
            created_by: systemActor.id,
            updated_by: systemActor.id,
          },
        });

      const zoneA = await tx.locations.upsert({
        where: {
          warehouse_id_code: { warehouse_id: warehouse.id, code: 'ZONE-A' },
        },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          warehouse_id: warehouse.id,
          code: 'ZONE-A',
          location_type: LOCATION_TYPE.ZONE,
          full_path: 'WH01/ZONE-A',
          purpose: LOCATION_PURPOSE.STORAGE,
        },
      });

      const aisleA = await tx.locations.upsert({
        where: {
          warehouse_id_code: { warehouse_id: warehouse.id, code: 'AISLE-A' },
        },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          warehouse_id: warehouse.id,
          parent_id: zoneA.id,
          code: 'AISLE-A',
          location_type: LOCATION_TYPE.AISLE,
          full_path: 'WH01/ZONE-A/AISLE-A',
          purpose: LOCATION_PURPOSE.STORAGE,
        },
      });
      const rackA = await tx.locations.upsert({
        where: {
          warehouse_id_code: { warehouse_id: warehouse.id, code: 'RACK-A' },
        },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          warehouse_id: warehouse.id,
          parent_id: aisleA.id,
          code: 'RACK-A',
          location_type: LOCATION_TYPE.RACK,
          full_path: 'WH01/ZONE-A/AISLE-A/RACK-A',
          purpose: LOCATION_PURPOSE.STORAGE,
        },
      });
      const bin01 = await tx.locations.upsert({
        where: {
          warehouse_id_code: {
            warehouse_id: warehouse.id,
            code: 'A01-R01-B01',
          },
        },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          warehouse_id: warehouse.id,
          parent_id: rackA.id,
          code: 'A01-R01-B01',
          location_type: LOCATION_TYPE.BIN,
          full_path: 'WH01/ZONE-A/AISLE-A/RACK-A/A01-R01-B01',
          purpose: LOCATION_PURPOSE.STORAGE,
          is_pickable: true,
        },
      });
      await tx.locations.upsert({
        where: {
          warehouse_id_code: { warehouse_id: warehouse.id, code: 'RECV-01' },
        },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          warehouse_id: warehouse.id,
          parent_id: rackA.id,
          code: 'RECV-01',
          location_type: LOCATION_TYPE.BIN,
          full_path: 'WH01/ZONE-A/AISLE-A/RACK-A/RECV-01',
          purpose: LOCATION_PURPOSE.RECV,
          is_pickable: false,
        },
      });

      // ==========================================
      // DOMAIN C - PRODUCT & SUPPLIER
      // ==========================================
      const category = await tx.categories.upsert({
        where: { code: 'VEG' },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: 'VEG',
          name: 'Rau củ quả tươi',
          description: 'Nông sản rau củ quả tươi sống',
        },
      });

      const supplier = await tx.suppliers.upsert({
        where: { code: 'SUP001' },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: 'SUP001',
          name: 'Nông Trại Đà Lạt Fresh',
          tax_code: '0312345678',
          contact_name: 'Nguyễn Văn Định',
          contact_email: 'dinh@dalatfresh.com',
          contact_phone: '0909123456',
          status: STATUS.ACTIVE,
        },
      });

      const uomKg = await tx.uoms.upsert({
        where: { code: UOM_CODE.KG },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: UOM_CODE.KG,
          name: 'Kilogram',
          uom_type: UOM_TYPE.WEIGHT,
          decimal_scale: 4,
        },
      });

      const uomBox = await tx.uoms.upsert({
        where: { code: 'BOX' },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: 'BOX',
          name: 'Thùng 12kg',
          uom_type: UOM_TYPE.PACK,
          decimal_scale: 0,
        },
      });

      const skuTomato = await tx.skus.upsert({
        where: { sku_code: 'SKU-TOMATO-01' },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          sku_code: 'SKU-TOMATO-01',
          name: 'Cà chua Đà Lạt Tươi',
          category_id: category.id,
          status: STATUS.ACTIVE,
          is_lot_tracked: true,
          is_expiry_tracked: true,
          default_shelf_life_days: 14,
        },
      });

      await tx.sku_uoms.upsert({
        where: { sku_id_uom_id: { sku_id: skuTomato.id, uom_id: uomKg.id } },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          sku_id: skuTomato.id,
          uom_id: uomKg.id,
          is_base: true,
          conversion_type: WEIGHT_MODE.FIXED,
          factor_to_base: 1,
        },
      });

      // ==========================================
      // DOMAIN D - INVENTORY MODEL
      // ==========================================
      const lot01 = await tx.lots.upsert({
        where: {
          sku_id_lot_no: { sku_id: skuTomato.id, lot_no: 'LOT-20260901' },
        },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          sku_id: skuTomato.id,
          lot_no: 'LOT-20260901',
          manufactured_at: new Date('2026-09-20'),
          expiry_date: new Date('2026-10-04'),
          status: STATUS.ACTIVE,
        },
      });

      const inventoryRecord = await tx.inventory.upsert({
        where: {
          location_id_sku_id_lot_id: {
            location_id: bin01.id,
            sku_id: skuTomato.id,
            lot_id: lot01.id,
          },
        },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          warehouse_id: warehouse.id,
          location_id: bin01.id,
          sku_id: skuTomato.id,
          lot_id: lot01.id,
          qty_on_hand: 120.0,
          qty_reserved: 20.0,
          version: 0,
        },
      });

      // ==========================================
      // DOMAIN E - STOCK LEDGER & MOVEMENT
      // ==========================================
      const refSO = await tx.reference_types.upsert({
        where: { code: REFERENCE_TYPE.SO },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: REFERENCE_TYPE.SO,
          name: 'Sales Order',
          description: 'Đơn xuất bán hàng',
        },
      });

      const refReceipt = await tx.reference_types.upsert({
        where: { code: REFERENCE_TYPE.RECEIPT },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: REFERENCE_TYPE.RECEIPT,
          name: 'Goods Receipt',
          description: 'Chứng từ nhận hàng nhập kho',
        },
      });

      const moveReceipt = await tx.movement_types.upsert({
        where: { code: MOVEMENT_TYPE.RECEIPT },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          code: MOVEMENT_TYPE.RECEIPT,
          name: 'Nhập hàng từ NCC',
          direction: MOVEMENT_DIRECTION.IN,
          description: 'Bút toán nhập kho từ nhà cung cấp',
        },
      });

      await tx.stock_ledger.upsert({
        where: { entry_key: 'SEED-RECEIPT-TOMATO-01' },
        update: {},
        create: {
          created_by: systemActor.id,
          entry_key: 'SEED-RECEIPT-TOMATO-01',
          warehouse_id: warehouse.id,
          location_id: bin01.id,
          sku_id: skuTomato.id,
          lot_id: lot01.id,
          movement_type_id: moveReceipt.id,
          reference_type_id: refReceipt.id,
          reference_id: 'SEED-RECEIPT-01',
          qty_change: 120,
          qty_before: 0,
          qty_after: 120,
        },
      });
      await tx.inventory_reservations.upsert({
        where: { reservation_key: '00000000-0000-4000-8000-000000000001' },
        update: {},
        create: {
          created_by: systemActor.id,
          updated_by: systemActor.id,
          reservation_key: '00000000-0000-4000-8000-000000000001',
          inventory_id: inventoryRecord.id,
          reference_type_id: refSO.id,
          reference_id: 'SEED-SO-01',
          quantity: 20,
          status: STATUS.ACTIVE,
        },
      });

      console.log('✅ Database seeding finished successfully!');
    },
    { timeout: 30000 },
  );
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
