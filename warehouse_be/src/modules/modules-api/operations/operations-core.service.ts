import {
  DECIMAL_LIMIT,
  LOCATION_PURPOSE,
  LOCATION_TYPE,
  MOVEMENT_DIRECTION,
  MOVEMENT_TYPE,
  PRISMA_ERROR,
  STATUS,
} from '../../../common/constant';

import { lotCanCirculate, lockLot } from './lot-policy';
import { assertWarehouseScope } from './warehouse-scope';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { InventoryLedgerService } from '../inventory/inventory-ledger.service';
import { UomConversionService } from '../master-data/services/uom-conversion.service';
import { randomUUID } from 'crypto';

export type Tx = Prisma.TransactionClient;
export const decimal = (value: Prisma.Decimal.Value) =>
  new Prisma.Decimal(value);
export const number = (value: Prisma.Decimal.Value) =>
  decimal(value).toNumber();
export const sum = (values: Prisma.Decimal.Value[]) =>
  values.reduce<Prisma.Decimal>(
    (total, value) => total.plus(value),
    decimal(0),
  );
export const json = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(
    JSON.stringify(value, (_key, item) =>
      typeof item === 'bigint'
        ? Number.isSafeInteger(Number(item))
          ? Number(item)
          : item.toString()
        : item,
    ),
  );
export const assertState = (actual: string, allowed: string[]) => {
  if (!allowed.includes(actual))
    throw new ConflictException(
      `Trạng thái ${actual} không cho phép thao tác này`,
    );
};
export const positive = (value: Prisma.Decimal.Value) => {
  const result = decimal(value);
  if (
    !result.isFinite() ||
    !result.greaterThan(0) ||
    result.decimalPlaces() > DECIMAL_LIMIT.SCALE
  )
    throw new BadRequestException(
      'Số lượng phải dương, tối đa 4 chữ số thập phân',
    );
  return result;
};

@Injectable()
export class OperationsCoreService {
  constructor(
    readonly prisma: PrismaService,
    readonly ledger: InventoryLedgerService,
    readonly uom: UomConversionService,
  ) {}

  scope(warehouseId: bigint) {
    assertWarehouseScope(this.prisma, warehouseId);
  }

  async warehouse(tx: Tx, id: bigint) {
    this.scope(id);
    const warehouse = await tx.warehouses.findUnique({ where: { id } });
    if (!warehouse) throw new NotFoundException('Kho không tồn tại');
    if (warehouse.status !== STATUS.ACTIVE)
      throw new BadRequestException('Kho đã ngừng hoạt động');
    return warehouse;
  }

  async write<T>(
    warehouseId: number | bigint,
    operation: (tx: Tx, actor: bigint) => Promise<T>,
    additionalWarehouses: bigint[] = [],
  ) {
    const id = BigInt(warehouseId);
    this.scope(id);
    const actor = this.prisma.currentActorId();
    try {
      return await this.prisma.withActor(actor, async (tx) => {
        // Every operating write in a warehouse takes this lock before reading stock.
        // Core ledger version checks also detect writes from other inventory modules.
        const warehouseIds = [...new Set([id, ...additionalWarehouses])].sort(
          (a, b) => (a < b ? -1 : 1),
        );
        for (const warehouseId of warehouseIds) {
          this.scope(warehouseId);
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`wms-operations:${warehouseId}`}, 0))::text`;
          await this.warehouse(tx, warehouseId);
        }
        await this.warehouse(tx, id);
        return operation(tx, actor);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (
          [
            PRISMA_ERROR.UNIQUE_CONSTRAINT,
            PRISMA_ERROR.RECORD_NOT_FOUND,
            PRISMA_ERROR.TRANSACTION_CONFLICT,
          ] as readonly string[]
        ).includes(error.code)
      )
        throw new ConflictException(
          'Dữ liệu đã thay đổi hoặc mã chứng từ bị trùng; tải lại và thử lại',
        );
      throw error;
    }
  }

  async sku(tx: Tx, id: bigint) {
    const sku = await tx.skus.findUnique({ where: { id } });
    if (!sku) throw new NotFoundException('SKU không tồn tại');
    if (sku.status !== STATUS.ACTIVE)
      throw new BadRequestException('SKU đã ngừng hoạt động');
    return sku;
  }

  async base(
    tx: Tx,
    skuId: bigint,
    quantity: number | string,
    uomId?: number | bigint,
  ) {
    positive(quantity);
    if (uomId) {
      const conversion = await this.uom.convertToBaseQuantity(
        skuId,
        uomId,
        quantity,
        tx,
      );
      return positive(conversion.baseQuantityExact ?? conversion.baseQuantity);
    }
    return positive(quantity);
  }

  async location(tx: Tx, id: bigint, warehouseId: bigint, purpose?: string) {
    const location = await tx.locations.findUnique({ where: { id } });
    if (!location || location.warehouse_id !== warehouseId)
      throw new BadRequestException('Vị trí không thuộc kho của chứng từ');
    if (
      !location.is_active ||
      location.location_type !== LOCATION_TYPE.BIN ||
      (purpose && location.purpose !== purpose)
    )
      throw new BadRequestException(
        `Vị trí phải là BIN hoạt động${purpose ? ` thuộc ${purpose}` : ''}`,
      );
    return location;
  }

  async lockInventory(tx: Tx, id: bigint) {
    const identity = await tx.inventory.findUnique({
      where: { id },
      select: { location_id: true, lot_id: true },
    });
    if (!identity) throw new NotFoundException('Tồn kho không tồn tại');
    await lockAndAssertLocationsAvailable(tx, [identity.location_id]);
    await tx.$queryRaw`SELECT id FROM inventory WHERE id = ${id} FOR UPDATE`;
    await lockLot(tx, identity.lot_id);
    const inventory = await tx.inventory.findUnique({
      where: { id },
      include: { location: true, sku: true, lot: true },
    });
    if (!inventory) throw new NotFoundException('Tồn kho không tồn tại');
    return inventory;
  }

  async inventory(
    tx: Tx,
    locationId: bigint,
    skuId: bigint,
    lotId: bigint | null,
  ) {
    return tx.inventory.findFirst({
      where: { location_id: locationId, sku_id: skuId, lot_id: lotId },
    });
  }

  async assertCirculation(tx: Tx, skuId: bigint, lotId: bigint | null) {
    await lockLot(tx, lotId);
    const sku = await this.sku(tx, skuId);
    const lot =
      lotId === null
        ? null
        : await tx.lots.findUnique({ where: { id: lotId } });
    if (
      (lotId !== null && (!lot || lot.sku_id !== skuId)) ||
      !lotCanCirculate({ sku, lot })
    )
      throw new BadRequestException(
        'Lô đã hết hạn hoặc ngừng hoạt động; chỉ được chuyển đến khu cách ly/hàng hỏng',
      );
  }

  eligible(inv: {
    location: { is_active: boolean; is_pickable: boolean; purpose: string };
    sku: { status: string; is_expiry_tracked: boolean };
    lot: { status: string; expiry_date: Date | null } | null;
    is_blocked?: boolean;
  }) {
    return (
      !inv.is_blocked &&
      inv.location.is_active &&
      inv.location.is_pickable &&
      [LOCATION_PURPOSE.STORAGE, LOCATION_PURPOSE.NEAR_EXPIRY].includes(
        inv.location.purpose as typeof LOCATION_PURPOSE.STORAGE,
      ) &&
      lotCanCirculate(inv)
    );
  }

  async reserveBalance(tx: Tx, inventoryId: bigint, delta: Prisma.Decimal) {
    await this.ledger.changeReservedInTransaction(tx, inventoryId, delta);
  }

  async types(tx: Tx, code: string, actor: bigint) {
    const ref = await tx.reference_types.upsert({
      where: { code },
      update: {},
      create: { code, name: code, created_by: actor, updated_by: actor },
    });
    return ref.id;
  }

  async move(
    tx: Tx,
    actor: bigint,
    reference: {
      warehouseId: bigint;
      destinationWarehouseId?: bigint;
      code: string;
      no: string;
      lineId: string;
    },
    from: bigint,
    to: bigint | null,
    skuId: bigint,
    lotId: bigint | null,
    quantity: Prisma.Decimal,
    key: string,
  ) {
    await lockAndAssertLocationsAvailable(tx, to ? [from, to] : [from]);
    const referenceTypeId = await this.types(tx, reference.code, actor);
    const type = async (suffix: string, direction: string) =>
      (
        await tx.movement_types.upsert({
          where: { code: suffix },
          update: {},
          create: {
            code: suffix,
            name: suffix,
            direction,
            created_by: actor,
            updated_by: actor,
          },
        })
      ).id;
    const group = randomUUID();
    const shared = {
      warehouseId: reference.warehouseId,
      skuId,
      lotId,
      referenceTypeId,
      referenceId: reference.no,
      referenceLineId: reference.lineId,
      transactionGroupId: group,
    };
    const out = await this.ledger.recordMovementInTransaction(
      tx,
      {
        ...shared,
        locationId: from,
        movementTypeId: await type(
          to ? `${reference.code}_OUT` : MOVEMENT_TYPE.SHIP,
          MOVEMENT_DIRECTION.OUT,
        ),
        qtyChange: quantity.negated().toString(),
        entryKey: `${key}:OUT`,
      },
      { actorId: actor },
    );
    if (to)
      await this.ledger.recordMovementInTransaction(
        tx,
        {
          ...shared,
          warehouseId:
            reference.destinationWarehouseId ?? reference.warehouseId,
          locationId: to,
          movementTypeId: await type(
            `${reference.code}_IN`,
            MOVEMENT_DIRECTION.IN,
          ),
          qtyChange: quantity.toString(),
          entryKey: `${key}:IN`,
        },
        { actorId: actor },
      );
    return out.ledger.transaction_group_id;
  }
}
