import {
  LOCATION_TYPE,
  MOVEMENT_DIRECTION,
  MOVEMENT_TYPE,
  PRISMA_ERROR,
  REFERENCE_TYPE,
  STATUS,
  VALIDATION_PATTERN,
} from '../../../common/constant';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';
import { assertWarehouseScope } from '../operations/warehouse-scope';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { validateForPersistence } from '../../../common/validation';
import {
  RecordStockMovementContextDto,
  RecordStockMovementDto,
} from './dto/record-stock-movement.dto';
import {
  toInventoryCreateData,
  toInventoryUpdateData,
  toPrismaQuantity,
  toStockLedgerCreateData,
} from './mappers/inventory-ledger.mapper';
import {
  InventoryLedgerContext,
  InventoryLedgerDualRecordResult,
  InventoryLedgerRecordResult,
  InventoryLedgerTransaction,
  NormalizedStockMovement,
} from './types/inventory-ledger.types';
import { randomUUID } from 'crypto';
import { assertBinCapacity } from './location-capacity';

const isPrismaUniqueConflict = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === PRISMA_ERROR.UNIQUE_CONSTRAINT;

const isPrismaRecordNotFound = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === PRISMA_ERROR.RECORD_NOT_FOUND;

const sameNullableId = (
  left: bigint | null | undefined,
  right: bigint | null,
): boolean => (left ?? null) === right;

@Injectable()
export class InventoryLedgerService {
  /** The single balance writer for holds as well as physical movements.
   * Reservation rows are changed by the caller in this same transaction;
   * holds do not create fictitious physical ledger entries.
   */
  async changeReservedInTransaction(
    tx: InventoryLedgerTransaction,
    inventoryId: bigint,
    delta: Prisma.Decimal.Value,
  ) {
    const identity = await tx.inventory.findUnique({
      where: { id: inventoryId },
    });
    if (!identity) throw new NotFoundException('Tồn kho không tồn tại');
    assertWarehouseScope(this.prisma, identity.warehouse_id);
    await lockAndAssertLocationsAvailable(tx, [identity.location_id]);
    await tx.$queryRaw`SELECT id FROM inventory WHERE id = ${inventoryId} FOR UPDATE`;
    const current = await tx.inventory.findUniqueOrThrow({
      where: { id: inventoryId },
    });
    if (current.is_blocked && new Prisma.Decimal(delta).isPositive())
      throw new ConflictException(
        'Dòng tồn đang chờ kiểm tra sai lệch; không được giữ thêm hàng',
      );
    const reserved = new Prisma.Decimal(current.qty_reserved).plus(delta);
    if (
      !reserved.isFinite() ||
      reserved.decimalPlaces() > 4 ||
      reserved.isNegative() ||
      reserved.greaterThan(current.qty_on_hand)
    )
      throw new ConflictException(
        'Tồn khả dụng đã thay đổi hoặc không đủ; tải lại và phân bổ lại',
      );
    try {
      return await tx.inventory.update({
        where: { id: current.id, version: current.version },
        data: { qty_reserved: reserved, version: { increment: 1 } },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === PRISMA_ERROR.RECORD_NOT_FOUND
      )
        throw new ConflictException('Tồn kho đã thay đổi; tải lại và thử lại');
      throw error;
    }
  }

  async requestAdjustmentInTransaction(
    tx: InventoryLedgerTransaction,
    inventoryId: bigint,
    countedQuantity: Prisma.Decimal.Value,
    reason: string,
    actorId: bigint,
  ) {
    const inv = await tx.inventory.findUniqueOrThrow({
      where: { id: inventoryId },
    });
    assertWarehouseScope(this.prisma, inv.warehouse_id);
    await lockAndAssertLocationsAvailable(tx, [inv.location_id]);
    await tx.$queryRaw`SELECT id FROM inventory WHERE id = ${inventoryId} FOR UPDATE`;
    const current = await tx.inventory.findUniqueOrThrow({
      where: { id: inventoryId },
    });
    const counted = new Prisma.Decimal(countedQuantity);
    if (
      !counted.isFinite() ||
      counted.isNegative() ||
      counted.decimalPlaces() > 4 ||
      counted.lessThan(current.qty_reserved) ||
      counted.equals(current.qty_on_hand)
    )
      throw new BadRequestException(
        'Số thực đếm phải khác tồn hệ thống, không âm và không thấp hơn lượng đang giữ',
      );
    if (!reason.trim())
      throw new BadRequestException('Cần lý do yêu cầu điều chỉnh');
    if (current.is_blocked)
      throw new ConflictException('Dòng tồn đã có yêu cầu điều chỉnh đang chờ');
    const blocked = await tx.inventory.update({
      where: { id: current.id, version: current.version },
      data: { is_blocked: true, version: { increment: 1 } },
    });
    return tx.stock_adjustment_requests.create({
      data: {
        inventory_id: current.id,
        system_quantity: current.qty_on_hand,
        system_version: blocked.version,
        counted_quantity: counted,
        reason: reason.trim(),
        created_by: actorId,
        updated_by: actorId,
      },
    });
  }

  async unblockInTransaction(
    tx: InventoryLedgerTransaction,
    inventoryId: bigint,
  ) {
    return tx.inventory.update({
      where: { id: inventoryId },
      data: { is_blocked: false, version: { increment: 1 } },
    });
  }
  constructor(private readonly prisma: PrismaService) {}

  async recordMovement(
    input: RecordStockMovementDto,
    context?: InventoryLedgerContext,
  ): Promise<InventoryLedgerRecordResult> {
    const normalized = this.validateMovement(input);
    const validatedContext = this.resolveContext(context);
    const { actorId } = validatedContext;

    try {
      return await this.prisma.withActor(actorId, (tx) =>
        this.writeMovement(tx, normalized, validatedContext),
      );
    } catch (error) {
      if (!isPrismaUniqueConflict(error)) throw error;

      // A concurrent request may have committed the same entry while this
      // transaction rolled back. Resolve it only in a fresh transaction.
      const existing = await this.prisma.withActor(actorId, (tx) =>
        tx.stock_ledger.findUnique({
          where: { entry_key: normalized.entryKey },
        }),
      );
      if (!existing) throw error;
      return this.replayOrConflict(existing, normalized);
    }
  }

  async recordMovementInTransaction(
    tx: InventoryLedgerTransaction,
    input: RecordStockMovementDto,
    context?: InventoryLedgerContext,
  ): Promise<InventoryLedgerRecordResult> {
    const normalized = this.validateMovement(input);
    const validatedContext = this.resolveContext(context);
    return this.writeMovement(tx, normalized, validatedContext);
  }

  /**
   * BR-D-09: Thẻ kho đối ứng - Giao dịch điều chuyển / dịch chuyển vị trí (Double-entry movement).
   * Phát sinh đầy đủ cặp giao dịch đối ứng (OUT/IN) cùng transaction_group_id để tổng chênh lệch = 0.
   */
  async recordDualMovement(
    outMovement: RecordStockMovementDto,
    inMovement: RecordStockMovementDto,
    context?: InventoryLedgerContext,
  ): Promise<InventoryLedgerDualRecordResult> {
    const validatedContext = this.resolveContext(context);
    return await this.prisma.withActor(validatedContext.actorId, (tx) =>
      this.recordDualMovementInTransaction(
        tx,
        outMovement,
        inMovement,
        validatedContext,
      ),
    );
  }

  async recordDualMovementInTransaction(
    tx: InventoryLedgerTransaction,
    outMovement: RecordStockMovementDto,
    inMovement: RecordStockMovementDto,
    context?: InventoryLedgerContext,
  ): Promise<InventoryLedgerDualRecordResult> {
    const validatedContext = this.resolveContext(context);
    const normalizedOut = this.validateMovement(outMovement);
    const normalizedIn = this.validateMovement(inMovement);

    // BR-D-09: Validate đối ứng số lượng
    if (!normalizedOut.qtyChange.isNegative()) {
      throw new BadRequestException(
        'Outward movement in a reciprocal pair must have a negative quantity',
      );
    }
    if (!normalizedIn.qtyChange.isPositive()) {
      throw new BadRequestException(
        'Inward movement in a reciprocal pair must have a positive quantity',
      );
    }
    if (!normalizedOut.qtyChange.plus(normalizedIn.qtyChange).isZero()) {
      throw new BadRequestException(
        'Reciprocal movement pair must balance to zero (BR-D-09): sum(qtyChange) = 0',
      );
    }

    // Đảm bảo cùng transaction_group_id
    const sharedGroupId =
      normalizedOut.transactionGroupId ||
      normalizedIn.transactionGroupId ||
      randomUUID();

    const synchronizedOut = {
      ...normalizedOut,
      transactionGroupId: sharedGroupId,
    };
    const synchronizedIn = {
      ...normalizedIn,
      transactionGroupId: sharedGroupId,
    };

    await lockAndAssertLocationsAvailable(tx, [
      normalizedOut.locationId,
      normalizedIn.locationId,
    ]);
    const outResult = await this.writeMovement(
      tx,
      synchronizedOut,
      validatedContext,
    );
    const inResult = await this.writeMovement(
      tx,
      synchronizedIn,
      validatedContext,
    );

    return { outResult, inResult };
  }

  private resolveContext(context?: InventoryLedgerContext) {
    const actorId = context?.actorId ?? this.prisma.currentActorId();
    return this.validateContext({ actorId });
  }

  private validateMovement(input: RecordStockMovementDto) {
    const validated = validateForPersistence(RecordStockMovementDto, input);
    const qtyChange = toPrismaQuantity(validated.qtyChange);

    return {
      ...validated,
      lotId: validated.lotId ?? null,
      referenceLineId: validated.referenceLineId ?? null,
      reversalOfId: validated.reversalOfId ?? null,
      qtyChange,
      note: validated.note ?? null,
    };
  }

  private validateContext(context: InventoryLedgerContext) {
    return validateForPersistence(RecordStockMovementContextDto, context);
  }

  private async writeMovement(
    tx: InventoryLedgerTransaction,
    input: NormalizedStockMovement,
    context: ReturnType<InventoryLedgerService['validateContext']>,
  ): Promise<InventoryLedgerRecordResult> {
    assertWarehouseScope(this.prisma, input.warehouseId);
    const existingLedger = await tx.stock_ledger.findUnique({
      where: { entry_key: input.entryKey },
    });
    if (existingLedger) return this.replayOrConflict(existingLedger, input);

    const warehouse = await tx.warehouses.findUnique({
      where: { id: input.warehouseId },
    });
    if (!warehouse) {
      throw new NotFoundException(
        `Warehouse #${input.warehouseId} was not found`,
      );
    }
    if (warehouse.status !== STATUS.ACTIVE) {
      throw new BadRequestException(
        'Stock cannot be changed in an inactive warehouse',
      );
    }

    const location = await tx.locations.findUnique({
      where: { id: input.locationId },
    });
    if (!location) {
      throw new NotFoundException(
        `Location #${input.locationId} was not found`,
      );
    }
    if (
      location.warehouse_id !== input.warehouseId ||
      !location.is_active ||
      location.location_type !== LOCATION_TYPE.BIN
    ) {
      throw new BadRequestException(
        'Stock location must be an active BIN in the requested warehouse',
      );
    }

    const sku = await tx.skus.findUnique({ where: { id: input.skuId } });
    if (!sku) throw new NotFoundException(`SKU #${input.skuId} was not found`);
    if (sku.is_lot_tracked !== (input.lotId !== null)) {
      throw new BadRequestException(
        sku.is_lot_tracked
          ? 'A lot is required for this SKU'
          : 'A lot cannot be assigned to a SKU that is not lot-tracked',
      );
    }

    if (input.lotId !== null) {
      const lot = await tx.lots.findUnique({ where: { id: input.lotId } });
      if (!lot)
        throw new NotFoundException(`Lot #${input.lotId} was not found`);
      if (lot.sku_id !== input.skuId) {
        throw new BadRequestException('The lot belongs to a different SKU');
      }
    }

    const movementType = await tx.movement_types.findUnique({
      where: { id: input.movementTypeId },
    });
    if (!movementType) {
      throw new NotFoundException(
        `Movement type #${input.movementTypeId} was not found`,
      );
    }
    if (!movementType.is_active) {
      throw new BadRequestException('The movement type is inactive');
    }
    this.validateDirection(movementType.direction, input.qtyChange);

    const referenceType = await tx.reference_types.findUnique({
      where: { id: input.referenceTypeId },
    });
    if (!referenceType) {
      throw new NotFoundException(
        `Reference type #${input.referenceTypeId} was not found`,
      );
    }
    if (!referenceType.is_active) {
      throw new BadRequestException('The reference type is inactive');
    }

    if (input.reversalOfId !== null) {
      await this.validateReversal(tx, input);
    }

    const approvedCycleCountId = await this.approvedAdjustment(
      tx,
      input,
      context.actorId,
      referenceType.code,
      movementType.code,
    );
    await lockAndAssertLocationsAvailable(
      tx,
      [input.locationId],
      approvedCycleCountId,
    );
    if (input.qtyChange.isPositive())
      await assertBinCapacity(
        tx,
        input.locationId,
        input.skuId,
        input.qtyChange,
      );
    const currentInventory = await this.findInventory(tx, input);

    if (currentInventory?.is_blocked) {
      const request = await tx.stock_adjustment_requests.findFirst({
        where: { inventory_id: currentInventory.id, status: STATUS.PENDING },
      });
      if (
        !request ||
        referenceType.code !== REFERENCE_TYPE.ADJUSTMENT ||
        movementType.code !==
          (input.qtyChange.isPositive()
            ? MOVEMENT_TYPE.ADJUST_IN
            : MOVEMENT_TYPE.ADJUST_OUT) ||
        request.created_by === context.actorId ||
        request.system_version !== currentInventory.version ||
        input.entryKey !== `MANUAL_ADJUST:${request.id}` ||
        input.referenceId !== `MANUAL:${request.id}` ||
        !request.counted_quantity
          .minus(request.system_quantity)
          .equals(input.qtyChange)
      )
        throw new ConflictException(
          'Dòng tồn đang chờ duyệt sai lệch; không được dịch chuyển',
        );
    }
    const qtyBefore = new Prisma.Decimal(currentInventory?.qty_on_hand ?? 0);
    const qtyAfter = qtyBefore.plus(input.qtyChange);
    const qtyReserved = new Prisma.Decimal(currentInventory?.qty_reserved ?? 0);
    if (qtyAfter.isNegative() || qtyAfter.lessThan(qtyReserved)) {
      throw new BadRequestException(
        'The movement would make on-hand stock negative or lower than reserved stock',
      );
    }

    const inventory = currentInventory
      ? await this.updateInventoryOptimistically(
          tx,
          currentInventory,
          qtyAfter,
          context.actorId,
        )
      : await this.createInventorySafely(tx, input, qtyAfter, context.actorId);

    const ledger = await tx.stock_ledger.create({
      data: toStockLedgerCreateData(
        input,
        qtyBefore,
        qtyAfter,
        context.actorId,
      ),
    });

    return { ledger, inventory, replayed: false };
  }

  private async approvedAdjustment(
    tx: InventoryLedgerTransaction,
    input: NormalizedStockMovement,
    actor: bigint,
    referenceCode: string,
    movementCode: string,
  ): Promise<bigint | undefined> {
    if (
      referenceCode !== REFERENCE_TYPE.ADJUSTMENT ||
      movementCode !==
        (input.qtyChange.isPositive()
          ? MOVEMENT_TYPE.ADJUST_IN
          : MOVEMENT_TYPE.ADJUST_OUT) ||
      !VALIDATION_PATTERN.POSITIVE_INTEGER.test(input.referenceId)
    )
      return undefined;
    const adjustment = await tx.inventory_adjustments.findUnique({
      where: { id: BigInt(input.referenceId) },
      include: { cycle_count: { include: { items: true } } },
    });
    const session = adjustment?.cycle_count;
    const item = session?.items.find(
      (i) => i.id.toString() === input.referenceLineId,
    );
    if (
      adjustment?.status === STATUS.PENDING &&
      session?.status === STATUS.PENDING_APPROVAL &&
      session.created_by !== actor &&
      adjustment.created_by !== actor &&
      session.warehouse_id === input.warehouseId &&
      item &&
      item.location_id === input.locationId &&
      item.sku_id === input.skuId &&
      item.lot_id === input.lotId &&
      item.variance?.equals(input.qtyChange) &&
      input.entryKey === `CYCLE_COUNT_ADJUST:${session.id}:${item.id}`
    ) {
      return session.id;
    }
    return undefined;
  }

  private async updateInventoryOptimistically(
    tx: InventoryLedgerTransaction,
    currentInventory: Prisma.inventoryGetPayload<Record<string, never>>,
    qtyAfter: Prisma.Decimal,
    actorId: bigint,
  ): Promise<Prisma.inventoryGetPayload<Record<string, never>>> {
    try {
      return await tx.inventory.update({
        where: {
          id: currentInventory.id,
          version: currentInventory.version,
        },
        data: toInventoryUpdateData(qtyAfter, actorId),
      });
    } catch (error) {
      if (isPrismaRecordNotFound(error)) {
        throw new ConflictException(
          'Inventory changed during this movement; retry the operation',
        );
      }
      throw error;
    }
  }

  private async createInventorySafely(
    tx: InventoryLedgerTransaction,
    input: NormalizedStockMovement,
    qtyAfter: Prisma.Decimal,
    actorId: bigint,
  ): Promise<Prisma.inventoryGetPayload<Record<string, never>>> {
    try {
      return await tx.inventory.create({
        data: toInventoryCreateData(input, qtyAfter, actorId),
      });
    } catch (error) {
      if (isPrismaUniqueConflict(error)) {
        throw new ConflictException(
          'Inventory was created concurrently; retry the whole operation',
        );
      }
      throw error;
    }
  }

  private async findInventory(
    tx: InventoryLedgerTransaction,
    input: Pick<NormalizedStockMovement, 'locationId' | 'skuId' | 'lotId'>,
  ) {
    return input.lotId === null
      ? tx.inventory.findFirst({
          where: {
            location_id: input.locationId,
            sku_id: input.skuId,
            lot_id: null,
          },
        })
      : tx.inventory.findUnique({
          where: {
            location_id_sku_id_lot_id: {
              location_id: input.locationId,
              sku_id: input.skuId,
              lot_id: input.lotId,
            },
          },
        });
  }

  private validateDirection(
    direction: string,
    qtyChange: Prisma.Decimal,
  ): void {
    if (qtyChange.isZero()) {
      throw new BadRequestException(
        'A stock movement cannot have zero quantity',
      );
    }
    if (
      !(
        [
          MOVEMENT_DIRECTION.IN,
          MOVEMENT_DIRECTION.OUT,
          MOVEMENT_DIRECTION.EITHER,
        ] as readonly string[]
      ).includes(direction) ||
      (direction === MOVEMENT_DIRECTION.IN && !qtyChange.isPositive()) ||
      (direction === MOVEMENT_DIRECTION.OUT && !qtyChange.isNegative())
    ) {
      throw new BadRequestException(
        `Quantity sign does not match movement direction ${direction}`,
      );
    }
  }

  private async validateReversal(
    tx: InventoryLedgerTransaction,
    input: NormalizedStockMovement,
  ): Promise<void> {
    const original = await tx.stock_ledger.findUnique({
      where: { id: input.reversalOfId as bigint },
    });
    if (!original) {
      throw new NotFoundException(
        `Ledger entry #${input.reversalOfId} was not found`,
      );
    }
    if (
      original.warehouse_id !== input.warehouseId ||
      original.location_id !== input.locationId ||
      original.sku_id !== input.skuId ||
      !sameNullableId(original.lot_id, input.lotId) ||
      !new Prisma.Decimal(original.qty_change).negated().equals(input.qtyChange)
    ) {
      throw new BadRequestException(
        'A reversal must exactly offset the original movement for the same stock identity',
      );
    }
  }

  private replayOrConflict(
    existing: Prisma.stock_ledgerGetPayload<Record<string, never>>,
    input: NormalizedStockMovement,
  ): InventoryLedgerRecordResult {
    const samePayload =
      existing.warehouse_id === input.warehouseId &&
      existing.location_id === input.locationId &&
      existing.sku_id === input.skuId &&
      sameNullableId(existing.lot_id, input.lotId) &&
      existing.movement_type_id === input.movementTypeId &&
      existing.reference_type_id === input.referenceTypeId &&
      existing.reference_id === input.referenceId &&
      (existing.reference_line_id ?? null) === input.referenceLineId &&
      (input.transactionGroupId === undefined ||
        existing.transaction_group_id === input.transactionGroupId) &&
      new Prisma.Decimal(existing.qty_change).equals(input.qtyChange) &&
      sameNullableId(existing.reversal_of_id, input.reversalOfId) &&
      (existing.note ?? null) === input.note;

    if (!samePayload) {
      throw new ConflictException(
        `Entry key '${input.entryKey}' was already used for a different movement`,
      );
    }
    return { ledger: existing, inventory: null, replayed: true };
  }
}
