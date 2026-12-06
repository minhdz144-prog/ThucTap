import {
  STATUS,
  MOVEMENT_TYPE,
  REFERENCE_TYPE,
  MOVEMENT_DIRECTION,
} from '../../../common/constant';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { InventoryLedgerService } from './inventory-ledger.service';
import { assertWarehouseScope } from '../operations/warehouse-scope';
import type { RequestStockAdjustmentDto } from './dto/stock-adjustment.dto';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';

const include = {
  inventory: { include: { sku: true, lot: true, location: true } },
  creator: { select: { id: true, full_name: true } },
  updater: { select: { id: true, full_name: true } },
} as const;

@Injectable()
export class StockAdjustmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: InventoryLedgerService,
  ) {}
  async list(warehouseId: number | string) {
    assertWarehouseScope(this.prisma, BigInt(warehouseId));
    const [pending, history] = await Promise.all([
      this.prisma.stock_adjustment_requests.findMany({
        where: {
          inventory: { warehouse_id: BigInt(warehouseId) },
          status: STATUS.PENDING,
        },
        include,
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.stock_adjustment_requests.findMany({
        where: {
          inventory: { warehouse_id: BigInt(warehouseId) },
          status: { not: STATUS.PENDING },
        },
        include,
        orderBy: { created_at: 'desc' },
        take: 200,
      }),
    ]);
    return [...pending, ...history];
  }

  async request(dto: RequestStockAdjustmentDto) {
    assertWarehouseScope(this.prisma, BigInt(dto.warehouseId));
    const actor = this.prisma.currentActorId();
    return this.prisma.withActor(actor, async (tx) => {
      const inv = await tx.inventory.findUnique({
        where: { id: BigInt(dto.inventoryId) },
      });
      if (!inv || inv.warehouse_id !== BigInt(dto.warehouseId))
        throw new NotFoundException('Dòng tồn không thuộc kho đã chọn');
      return this.ledger.requestAdjustmentInTransaction(
        tx,
        inv.id,
        dto.countedQuantity,
        dto.reason,
        actor,
      );
    });
  }
  async review(id: string, warehouseId: number | string, approved: boolean) {
    if (!/^[1-9]\d*$/.test(id))
      throw new BadRequestException('Mã yêu cầu không hợp lệ');
    const requestId = BigInt(id),
      warehouse = BigInt(warehouseId),
      actor = this.prisma.currentActorId();
    assertWarehouseScope(this.prisma, warehouse);
    return this.prisma.withActor(actor, async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`wms-operations:${warehouse}`}, 0))::text`;
      await tx.$queryRaw`SELECT id FROM stock_adjustment_requests WHERE id = ${requestId} FOR UPDATE`;
      const request = await tx.stock_adjustment_requests.findUnique({
        where: { id: requestId },
        include: { inventory: true },
      });
      if (!request || request.inventory.warehouse_id !== warehouse)
        throw new NotFoundException('Yêu cầu không thuộc kho đã chọn');
      if (request.created_by === actor)
        throw new ForbiddenException(
          'Người lập yêu cầu không được tự duyệt hoặc từ chối',
        );
      const target = approved ? STATUS.APPROVED : STATUS.REJECTED;
      if (request.status === target) return { ...request, replayed: true };
      if (request.status !== STATUS.PENDING)
        throw new ConflictException('Yêu cầu đã được xử lý');
      await lockAndAssertLocationsAvailable(tx, [
        request.inventory.location_id,
      ]);
      await tx.$queryRaw`SELECT id FROM inventory WHERE id = ${request.inventory_id} FOR UPDATE`;
      const inv = await tx.inventory.findUniqueOrThrow({
        where: { id: request.inventory_id },
      });
      if (approved) {
        if (
          !inv.is_blocked ||
          inv.version !== request.system_version ||
          !inv.qty_on_hand.equals(request.system_quantity)
        )
          throw new ConflictException(
            'Tồn đã thay đổi từ lúc lập yêu cầu; từ chối và lập lại theo số dư mới',
          );
        const delta = request.counted_quantity.minus(inv.qty_on_hand);
        const movement = await tx.movement_types.upsert({
          where: {
            code: delta.isPositive()
              ? MOVEMENT_TYPE.ADJUST_IN
              : MOVEMENT_TYPE.ADJUST_OUT,
          },
          update: {},
          create: {
            code: delta.isPositive()
              ? MOVEMENT_TYPE.ADJUST_IN
              : MOVEMENT_TYPE.ADJUST_OUT,
            name: 'Điều chỉnh tồn đã duyệt',
            direction: MOVEMENT_DIRECTION.EITHER,
            created_by: actor,
            updated_by: actor,
          },
        });
        const reference = await tx.reference_types.upsert({
          where: { code: REFERENCE_TYPE.ADJUSTMENT },
          update: {},
          create: {
            code: REFERENCE_TYPE.ADJUSTMENT,
            name: 'Điều chỉnh tồn',
            created_by: actor,
            updated_by: actor,
          },
        });
        await this.ledger.recordMovementInTransaction(
          tx,
          {
            warehouseId: warehouse,
            locationId: inv.location_id,
            skuId: inv.sku_id,
            lotId: inv.lot_id,
            movementTypeId: movement.id,
            referenceTypeId: reference.id,
            referenceId: `MANUAL:${request.id}`,
            entryKey: `MANUAL_ADJUST:${request.id}`,
            qtyChange: delta.toString(),
            note: request.reason,
          },
          { actorId: actor },
        );
      }
      await this.ledger.unblockInTransaction(tx, inv.id);
      return tx.stock_adjustment_requests.update({
        where: { id: request.id },
        data: { status: target, updated_by: actor },
        include,
      });
    });
  }
}
