import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import {
  LOCATION_TYPE,
  MOVEMENT_DIRECTION,
  MOVEMENT_TYPE,
  REFERENCE_TYPE,
  STATUS,
} from '../../../common/constant';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { InventoryLedgerService } from './inventory-ledger.service';
import {
  DisposeLotDto,
  LotDisposalCandidatesDto,
} from './dto/lot-disposal.dto';
import { assertWarehouseScope } from '../operations/warehouse-scope';
import {
  addCalendarDays,
  businessToday,
  expiryDays,
} from '../operations/expiry-date';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';
import { lockLot } from '../operations/lot-policy';

export function nearExpiryDays(): number {
  const days = Number(process.env.LOT_NEAR_EXPIRY_DAYS ?? 3);
  if (!Number.isInteger(days) || days < 0 || days > 30)
    throw new Error('LOT_NEAR_EXPIRY_DAYS must be an integer from 0 to 30');
  return days;
}

@Injectable()
export class LotDisposalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: InventoryLedgerService,
  ) {}

  async candidates(query: LotDisposalCandidatesDto) {
    const warehouseId = BigInt(query.warehouseId);
    assertWarehouseScope(this.prisma, warehouseId);
    const days = nearExpiryDays();
    const where: Prisma.inventoryWhereInput = {
      warehouse_id: warehouseId,
      qty_on_hand: { gt: 0 },
      lot: { expiry_date: { lte: addCalendarDays(businessToday(), days) } },
    };
    const page = query.page ?? 1,
      pageSize = query.pageSize ?? 20;
    const [items, total] = await Promise.all([
      this.prisma.inventory.findMany({
        where,
        include: { lot: true, sku: true, location: true },
        orderBy: [{ lot: { expiry_date: 'asc' } }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.inventory.count({ where }),
    ]);
    return {
      nearExpiryDays: days,
      items: items.map((i) => ({
        ...i,
        daysToExpiry: expiryDays(i.lot!.expiry_date),
        disposalBlocked: i.qty_reserved.greaterThan(0) || !i.location.is_active,
        blockedReason: i.qty_reserved.greaterThan(0)
          ? 'RESERVED_STOCK'
          : !i.location.is_active
            ? 'INACTIVE_LOCATION'
            : null,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async dispose(lotId: number, dto: DisposeLotDto) {
    const warehouseId = BigInt(dto.warehouseId);
    assertWarehouseScope(this.prisma, warehouseId);
    const operationNo = dto.operationNo.trim(),
      reason = dto.reason.trim();
    if (!operationNo || !reason || !dto.items?.length)
      throw new BadRequestException(
        'Cần mã yêu cầu, lý do và ít nhất một vị trí hủy',
      );
    const seen = new Set<number>();
    const items = dto.items
      .map((i) => {
        const quantity = new Prisma.Decimal(i.quantity);
        if (
          seen.has(i.inventoryId) ||
          !quantity.isFinite() ||
          !quantity.greaterThan(0) ||
          quantity.decimalPlaces() > 4
        )
          throw new BadRequestException(
            'Vị trí hủy bị lặp hoặc số lượng không hợp lệ',
          );
        seen.add(i.inventoryId);
        return { inventoryId: i.inventoryId, quantity: quantity.toString() };
      })
      .sort((a, b) => a.inventoryId - b.inventoryId);
    const fingerprint = createHash('sha256')
      .update(JSON.stringify({ lotId, reason, items }))
      .digest('hex');
    const key = createHash('sha256')
      .update(`${warehouseId}:${operationNo}`)
      .digest('hex');
    const actor = this.prisma.currentActorId();
    return this.prisma.withActor(actor, async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`wms-operations:${warehouseId}`}, 0))::text`;
      const warehouse = await tx.warehouses.findUnique({
        where: { id: warehouseId },
      });
      if (!warehouse || warehouse.status !== STATUS.ACTIVE)
        throw new BadRequestException(
          'Kho không tồn tại hoặc đã ngừng hoạt động',
        );
      const existing = await tx.stock_ledger.findMany({
        where: {
          warehouse_id: warehouseId,
          reference_id: operationNo,
          reference_type: { code: REFERENCE_TYPE.LOT_DISPOSAL },
        },
        orderBy: { id: 'asc' },
      });
      if (existing.length) {
        if (
          existing.length !== items.length ||
          existing.some(
            (e) =>
              e.note !==
              JSON.stringify({
                kind: REFERENCE_TYPE.LOT_DISPOSAL,
                fingerprint,
                reason,
              }),
          )
        )
          throw new ConflictException(
            'Mã yêu cầu hủy đã được dùng với nội dung khác',
          );
        return {
          operationNo,
          lotId,
          warehouseId: dto.warehouseId,
          ledger: existing,
          replayed: true,
        };
      }
      await lockLot(tx, BigInt(lotId));
      const lot = await tx.lots.findUnique({ where: { id: BigInt(lotId) } });
      if (!lot) throw new NotFoundException('Lô không tồn tại');
      const days = expiryDays(lot.expiry_date);
      if (days === null || days > nearExpiryDays())
        throw new BadRequestException('Chỉ hủy lô cận hạn hoặc đã hết hạn');
      const reference = await tx.reference_types.upsert({
        where: { code: REFERENCE_TYPE.LOT_DISPOSAL },
        update: {},
        create: {
          code: REFERENCE_TYPE.LOT_DISPOSAL,
          name: 'Hủy lô cận hạn/hết hạn',
          created_by: actor,
          updated_by: actor,
        },
      });
      const movement = await tx.movement_types.upsert({
        where: { code: MOVEMENT_TYPE.LOT_DISPOSE_OUT },
        update: {},
        create: {
          code: MOVEMENT_TYPE.LOT_DISPOSE_OUT,
          name: 'Xuất hủy lô',
          direction: MOVEMENT_DIRECTION.OUT,
          created_by: actor,
          updated_by: actor,
        },
      });
      const group = randomUUID(),
        ledger = [];
      // Validate every row before writing any movement; failure rolls back the whole operation.
      const rows = [];
      for (const i of items) {
        const identity = await tx.inventory.findUnique({
          where: { id: BigInt(i.inventoryId) },
        });
        if (
          !identity ||
          identity.warehouse_id !== warehouseId ||
          identity.lot_id !== lot.id
        )
          throw new BadRequestException('Tồn hủy không thuộc lô/kho đã chọn');
        await lockAndAssertLocationsAvailable(tx, [identity.location_id]);
        await tx.$queryRaw`SELECT id FROM inventory WHERE id = ${identity.id} FOR UPDATE`;
        const inv = await tx.inventory.findUniqueOrThrow({
          where: { id: identity.id },
          include: { location: true },
        });
        if (
          !inv.location.is_active ||
          inv.location.location_type !== LOCATION_TYPE.BIN
        )
          throw new BadRequestException(
            'Vị trí hủy phải là ô kệ đang hoạt động',
          );
        if (inv.qty_reserved.greaterThan(0))
          throw new ConflictException(
            'Lô đang giữ cho đơn hoặc đang soạn/đóng gói; giải quyết giữ chỗ trước khi hủy',
          );
        if (inv.qty_on_hand.lessThan(i.quantity))
          throw new ConflictException('Số lượng hủy vượt tồn thực tế');
        rows.push({ item: i, inv });
      }
      for (const [index, { item, inv }] of rows.entries()) {
        const result = await this.ledger.recordMovementInTransaction(
          tx,
          {
            warehouseId,
            locationId: inv.location_id,
            skuId: inv.sku_id,
            lotId: lot.id,
            referenceTypeId: reference.id,
            referenceId: operationNo,
            referenceLineId: inv.id.toString(),
            movementTypeId: movement.id,
            transactionGroupId: group,
            qtyChange: new Prisma.Decimal(item.quantity).negated().toString(),
            entryKey: `LOT-DISPOSE:${key}:${index}`,
            note: JSON.stringify({
              kind: REFERENCE_TYPE.LOT_DISPOSAL,
              fingerprint,
              reason,
            }),
          },
          { actorId: actor },
        );
        ledger.push(result.ledger);
      }
      return {
        operationNo,
        lotId,
        warehouseId: dto.warehouseId,
        ledger,
        replayed: false,
      };
    });
  }
}
