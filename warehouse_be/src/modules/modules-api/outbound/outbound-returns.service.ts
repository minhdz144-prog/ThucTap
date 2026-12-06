import {
  DECIMAL_LIMIT,
  LOCATION_PURPOSE,
  MOVEMENT_DIRECTION,
  MOVEMENT_TYPE,
  PAGINATION,
  REFERENCE_TYPE,
  RETURN_EVENT,
  RETURN_LOCATION_PURPOSE,
  RETURN_METADATA,
  RETURN_METADATA_PREFIX,
  RETURN_RECEIPT_INCLUDE,
  ReturnDisposition,
  SORT_ORDER,
  STATUS,
} from '../../../common/constant';
import {
  listWarehouseFilter,
  listWarehouseSql,
} from '../operations/warehouse-scope';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';
import {
  OperationQueryDto,
  dateFilter,
} from '../operations/dto/operation-query.dto';
import {
  OperationsCoreService,
  Tx,
  decimal,
  positive,
} from '../operations/operations-core.service';
import { StockLedgerHistoryQueryDto } from '../reports/dto/stock-ledger-history-query.dto';
import { ReceiveReturnDto } from './dto/receive-return.dto';
import {
  ReturnDestroyDto,
  ReturnQcDto,
  ReturnReverseDto,
} from './dto/return-actions.dto';
import {
  ReturnMetadata,
  fingerprint,
  parseReturnMetadata,
  returnEntryKey,
} from './return-metadata';

type Entry = Prisma.stock_ledgerGetPayload<{
  include: typeof RETURN_RECEIPT_INCLUDE;
}>;

const quantity = (value: Prisma.Decimal.Value) => {
  const result = positive(value);
  if (result.greaterThanOrEqualTo(DECIMAL_LIMIT.ABS_EXCLUSIVE_MAX))
    throw new BadRequestException('Số lượng vượt Decimal(18,4)');
  return result;
};

@Injectable()
export class OutboundReturnsService {
  constructor(private readonly core: OperationsCoreService) {}

  private async rows(tx: Tx, warehouseId: bigint, returnNo: string) {
    return tx.stock_ledger.findMany({
      where: {
        warehouse_id: warehouseId,
        reference_type: { code: REFERENCE_TYPE.CUSTOMER_RETURN },
        reference_id: returnNo,
      },
      include: RETURN_RECEIPT_INCLUDE,
      orderBy: { id: SORT_ORDER.ASC },
    });
  }

  private view(rows: Entry[], replayed = false) {
    const received = rows.filter(
      (e) => e.movement_type.code === MOVEMENT_TYPE.RETURN_IN,
    );
    if (!received.length)
      throw new NotFoundException('Phiếu trả hàng không tồn tại trong kho');
    const metadata = parseReturnMetadata(received[0].note);
    const legacyUnlinked = received.some(
      (e) =>
        !e.reference_line_id ||
        parseReturnMetadata(e.note)?.event !== RETURN_EVENT.RECEIVE,
    );
    const reversed = rows.some(
      (e) => e.movement_type.code === MOVEMENT_TYPE.RETURN_REVERSE_OUT,
    );
    const items = received.map((e) => {
      const m = parseReturnMetadata(e.note);
      const qcOut = rows.filter(
        (r) =>
          r.movement_type.code === MOVEMENT_TYPE.RETURN_QC_OUT &&
          parseReturnMetadata(r.note)?.receiptEntryId === e.id.toString(),
      );
      const processed = qcOut.reduce(
        (sum, r) => sum.minus(r.qty_change),
        decimal(0),
      );
      return {
        receiptEntryId: e.id.toString(),
        orderLineId: e.reference_line_id,
        skuId: Number(e.sku_id),
        skuCode: e.sku.sku_code,
        lotId: e.lot_id ? Number(e.lot_id) : null,
        lotNo: e.lot?.lot_no ?? null,
        returnedQuantity: e.qty_change.toNumber(),
        quantityExact: e.qty_change.toString(),
        disposition: m?.disposition ?? null,
        targetLocationId: Number(e.location_id),
        targetLocationCode: e.location.code,
        destroyedQuantity: rows
          .filter(
            (r) =>
              r.movement_type.code === MOVEMENT_TYPE.RETURN_DESTROY_OUT &&
              parseReturnMetadata(r.note)?.receiptEntryId === e.id.toString(),
          )
          .reduce((sum, r) => sum.minus(r.qty_change), decimal(0))
          .toNumber(),
        qcProcessedQuantity: processed.toNumber(),
        qcRemainingQuantity:
          !reversed && m?.disposition === ReturnDisposition.QC_PENDING
            ? e.qty_change.minus(processed).toNumber()
            : 0,
      };
    });
    return {
      returnNo: received[0].reference_id,
      originalOrderNo: metadata?.originalOrderNo ?? null,
      warehouseId: Number(received[0].warehouse_id),
      transactionGroupId: legacyUnlinked
        ? null
        : received[0].transaction_group_id,
      status: reversed
        ? STATUS.REVERSED
        : items.some((i) => i.qcRemainingQuantity > 0)
          ? STATUS.QC_PENDING
          : STATUS.RECEIVED,
      returnReason: metadata?.reason ?? null,
      note: metadata?.note ?? null,
      legacyUnlinked,
      receivedAt: received[0].created_at.toISOString(),
      createdBy: {
        id: received[0].created_by.toString(),
        username: received[0].creator.username,
      },
      items,
      inspectionEvents: rows
        .filter(
          (r) => parseReturnMetadata(r.note)?.event !== RETURN_EVENT.RECEIVE,
        )
        .map((r) => ({
          ledgerId: r.id.toString(),
          movementType: r.movement_type.code,
          quantity: r.qty_change.toString(),
          locationId: r.location_id.toString(),
          createdAt: r.created_at.toISOString(),
          createdBy: r.created_by.toString(),
          metadata: parseReturnMetadata(r.note),
          legacyNote: parseReturnMetadata(r.note) ? null : r.note,
        })),
      replayed,
    };
  }

  async detail(returnNo: string, warehouseId: number) {
    this.core.scope(BigInt(warehouseId));
    return this.view(
      await this.rows(this.core.prisma, BigInt(warehouseId), returnNo),
    );
  }

  private async returnable(
    tx: Tx,
    warehouseId: bigint,
    order: { id?: bigint; no?: string },
  ) {
    const original = await tx.outbound_orders.findFirst({
      where: {
        warehouse_id: warehouseId,
        ...(order.id ? { id: order.id } : { order_no: order.no }),
      },
      include: {
        items: {
          include: {
            sku: true,
            allocations: { include: { inventory: { include: { lot: true } } } },
          },
          orderBy: { id: SORT_ORDER.ASC },
        },
      },
    });
    if (!original)
      throw new NotFoundException('Đơn xuất gốc không tồn tại trong kho');
    if (
      original.status !== STATUS.SHIPPED &&
      original.status !== STATUS.PARTIALLY_SHIPPED
    )
      throw new BadRequestException('Chỉ nhận trả hàng từ đơn đã giao');
    // Qualify aggregate columns explicitly: Prisma 6 self-relation joins can
    // otherwise generate an ambiguous qty_change column for reversal filters.
    const returned = original.items.length
      ? await tx.$queryRaw<
          {
            reference_line_id: string;
            sku_id: bigint;
            lot_id: bigint | null;
            qty_change: Prisma.Decimal;
          }[]
        >`
      SELECT r.reference_line_id, r.sku_id, r.lot_id, SUM(r.qty_change) AS qty_change
      FROM stock_ledger r JOIN reference_types ref ON ref.id=r.reference_type_id
      JOIN movement_types m ON m.id=r.movement_type_id
      LEFT JOIN stock_ledger original ON original.id=r.reversal_of_id
      LEFT JOIN movement_types original_m ON original_m.id=original.movement_type_id
      WHERE r.warehouse_id=${warehouseId} AND ref.code=${REFERENCE_TYPE.CUSTOMER_RETURN}
        AND r.reference_line_id IN (${Prisma.join(original.items.map((i) => i.id.toString()))})
        AND (m.code=${MOVEMENT_TYPE.RETURN_IN} OR (m.code=${MOVEMENT_TYPE.RETURN_REVERSE_OUT} AND original_m.code=${MOVEMENT_TYPE.RETURN_IN}))
      GROUP BY r.reference_line_id, r.sku_id, r.lot_id`
      : [];
    const lines = original.items.flatMap((line) => {
      const shipped = new Map<
        string,
        { lotId: bigint | null; lotNo: string | null; quantity: Prisma.Decimal }
      >();
      for (const allocation of line.allocations) {
        if (!allocation.shipped_quantity.isPositive()) continue;
        const lotId = allocation.inventory.lot_id;
        const key = String(lotId);
        const current = shipped.get(key);
        shipped.set(key, {
          lotId,
          lotNo: allocation.inventory.lot?.lot_no ?? null,
          quantity: (current?.quantity ?? decimal(0)).plus(
            allocation.shipped_quantity,
          ),
        });
      }
      return [...shipped.values()].map((s) => {
        const used =
          returned.find(
            (r) =>
              r.reference_line_id === line.id.toString() &&
              r.sku_id === line.sku_id &&
              r.lot_id === s.lotId,
          )?.qty_change ?? decimal(0);
        return {
          orderLineId: line.id.toString(),
          skuId: Number(line.sku_id),
          skuCode: line.sku.sku_code,
          lotId: s.lotId ? Number(s.lotId) : null,
          lotNo: s.lotNo,
          shippedQuantity: s.quantity.toString(),
          returnedQuantity: used.toString(),
          remainingQuantity: Prisma.Decimal.max(
            0,
            s.quantity.minus(used),
          ).toString(),
        };
      });
    });
    const legacyCount = await tx.stock_ledger.count({
      where: {
        warehouse_id: warehouseId,
        reference_type: { code: REFERENCE_TYPE.CUSTOMER_RETURN },
        movement_type: { code: MOVEMENT_TYPE.RETURN_IN },
        OR: [
          { reference_line_id: null },
          { note: null },
          {
            NOT: { note: { startsWith: RETURN_METADATA_PREFIX } },
          },
        ],
      },
    });
    return {
      orderId: original.id.toString(),
      originalOrderNo: original.order_no,
      warehouseId: Number(warehouseId),
      legacyUnlinkedCount: legacyCount,
      items: lines,
    };
  }

  async returnableItems(orderId: number, warehouseId: number) {
    this.core.scope(BigInt(warehouseId));
    return this.returnable(this.core.prisma, BigInt(warehouseId), {
      id: BigInt(orderId),
    });
  }

  private assertReplay(
    rows: Entry[],
    event: ReturnMetadata['event'],
    hash: string,
    operationNo?: string,
  ) {
    const matching = rows.filter((r) => {
      const m = parseReturnMetadata(r.note);
      return (
        m?.event === event &&
        (event === RETURN_EVENT.RECEIVE || m.operationNo === operationNo)
      );
    });
    if (!matching.length) return false;
    if (matching.some((r) => parseReturnMetadata(r.note)?.fingerprint !== hash))
      throw new ConflictException(
        'Mã phiếu/thao tác đã dùng với nội dung khác',
      );
    return true;
  }

  async receive(dto: ReceiveReturnDto) {
    const returnNo = dto.returnNo?.trim();
    if (!returnNo || returnNo.length > 100)
      throw new BadRequestException('Cần returnNo ổn định, tối đa 100 ký tự');
    const normalized = {
      originalOrderNo: dto.originalOrderNo.trim(),
      reason: dto.returnReason.trim(),
      note: dto.note ?? null,
      items: dto.items
        .map((i) => ({
          line: i.orderLineId ?? null,
          sku: i.skuId,
          lot: i.lotId ?? null,
          quantity: quantity(i.returnedQuantity).toString(),
          disposition: i.disposition,
          location: i.targetLocationId,
        }))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    };
    const hash = fingerprint(normalized);
    return this.core.write(dto.warehouseId, async (tx, actor) => {
      const warehouseId = BigInt(dto.warehouseId);
      const existing = await this.rows(tx, warehouseId, returnNo);
      if (existing.length) {
        if (!this.assertReplay(existing, RETURN_EVENT.RECEIVE, hash))
          throw new ConflictException(
            'Mã phiếu cũ chưa có liên kết; cần đối soát',
          );
        return this.view(existing, true);
      }
      const available = await this.returnable(tx, warehouseId, {
        no: normalized.originalOrderNo,
      });
      if (available.legacyUnlinkedCount)
        throw new ConflictException(
          'Kho còn phiếu trả cũ chưa liên kết đơn; cần đối soát trước khi nhận thêm',
        );
      const requested = new Map<string, Prisma.Decimal>();
      const items = normalized.items.map((i) => {
        const matches = available.items.filter(
          (l) =>
            l.skuId === i.sku &&
            l.lotId === i.lot &&
            (!i.line || l.orderLineId === i.line),
        );
        if (matches.length !== 1)
          throw new BadRequestException(
            'SKU/lô chưa được giao hoặc cần orderLineId để xác định dòng đơn',
          );
        const line = matches[0];
        const key = `${line.orderLineId}:${line.lotId}`;
        const total = (requested.get(key) ?? decimal(0)).plus(i.quantity);
        if (total.greaterThan(line.remainingQuantity))
          throw new BadRequestException(
            `Dòng ${line.orderLineId}, lô ${line.lotId ?? '-'}: tổng trả vượt số đã giao còn được trả`,
          );
        requested.set(key, total);
        return { ...i, line: line.orderLineId };
      });
      await lockAndAssertLocationsAvailable(
        tx,
        items.map((i) => BigInt(i.location)),
      );
      for (const i of items) {
        await this.core.location(
          tx,
          BigInt(i.location),
          warehouseId,
          RETURN_LOCATION_PURPOSE[i.disposition],
        );
        await this.core.sku(tx, BigInt(i.sku));
        if (i.disposition === ReturnDisposition.RESTOCK)
          await this.core.assertCirculation(
            tx,
            BigInt(i.sku),
            i.lot ? BigInt(i.lot) : null,
          );
      }
      const referenceTypeId = await this.core.types(
        tx,
        REFERENCE_TYPE.CUSTOMER_RETURN,
        actor,
      );
      const movementTypeId = await this.movementType(
        tx,
        actor,
        MOVEMENT_TYPE.RETURN_IN,
        MOVEMENT_DIRECTION.IN,
      );
      const group = randomUUID();
      for (const [index, i] of items.entries()) {
        const metadata: ReturnMetadata = {
          kind: RETURN_METADATA.KIND,
          version: RETURN_METADATA.VERSION,
          event: RETURN_EVENT.RECEIVE,
          originalOrderNo: normalized.originalOrderNo,
          fingerprint: hash,
          disposition: i.disposition,
          reason: normalized.reason,
          note: dto.note,
        };
        await this.core.ledger.recordMovementInTransaction(
          tx,
          {
            warehouseId,
            locationId: BigInt(i.location),
            skuId: BigInt(i.sku),
            lotId: i.lot ? BigInt(i.lot) : null,
            referenceTypeId,
            referenceId: returnNo,
            referenceLineId: i.line,
            movementTypeId,
            transactionGroupId: group,
            qtyChange: i.quantity,
            entryKey: returnEntryKey(
              warehouseId,
              returnNo,
              RETURN_EVENT.RECEIVE,
              index,
            ),
            note: JSON.stringify(metadata),
          },
          { actorId: actor },
        );
      }
      return this.view(await this.rows(tx, warehouseId, returnNo));
    });
  }

  private async movementType(
    tx: Tx,
    actor: bigint,
    code: string,
    direction: string,
  ) {
    return (
      await tx.movement_types.upsert({
        where: { code },
        update: {},
        create: {
          code,
          name: code,
          direction,
          created_by: actor,
          updated_by: actor,
        },
      })
    ).id;
  }

  async qc(returnNo: string, dto: ReturnQcDto) {
    const operationNo = dto.operationNo.trim();
    const items = dto.items
      .map((i) => ({
        receiptEntryId: i.receiptEntryId,
        quantity: quantity(i.quantity).toString(),
        disposition: i.disposition,
        targetLocationId: i.targetLocationId,
      }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const hash = fingerprint({ items, note: dto.note ?? null });
    return this.core.write(dto.warehouseId, async (tx, actor) => {
      const warehouseId = BigInt(dto.warehouseId);
      const rows = await this.rows(tx, warehouseId, returnNo);
      const receipt = this.view(rows);
      if (receipt.legacyUnlinked)
        throw new ConflictException(
          'Phiếu cũ chưa liên kết không thể xử lý QC',
        );
      if (this.assertReplay(rows, RETURN_EVENT.QC, hash, operationNo))
        return this.view(rows, true);
      if (receipt.status === STATUS.REVERSED)
        throw new ConflictException('Phiếu đã đảo');
      const totals = new Map<string, Prisma.Decimal>();
      const resolved = items.map((i) => {
        const source = rows.find(
          (r) =>
            r.id.toString() === i.receiptEntryId &&
            r.movement_type.code === MOVEMENT_TYPE.RETURN_IN,
        );
        const processed = rows
          .filter(
            (r) =>
              r.movement_type.code === MOVEMENT_TYPE.RETURN_QC_OUT &&
              parseReturnMetadata(r.note)?.receiptEntryId === i.receiptEntryId,
          )
          .reduce((sum, r) => sum.minus(r.qty_change), decimal(0));
        if (
          !source ||
          parseReturnMetadata(source.note)?.disposition !==
            ReturnDisposition.QC_PENDING
        )
          throw new BadRequestException(
            'Dòng nhận không phải hàng đang chờ QC của phiếu',
          );
        const total = (totals.get(i.receiptEntryId) ?? decimal(0)).plus(
          i.quantity,
        );
        if (total.greaterThan(source.qty_change.minus(processed)))
          throw new BadRequestException(
            'Số lượng QC vượt lượng còn chờ kiểm tra',
          );
        if (
          ![ReturnDisposition.RESTOCK, ReturnDisposition.DAMAGED].includes(
            i.disposition,
          )
        )
          throw new BadRequestException('Kết quả QC phải RESTOCK hoặc DAMAGED');
        totals.set(i.receiptEntryId, total);
        return { ...i, source };
      });
      await lockAndAssertLocationsAvailable(
        tx,
        resolved.flatMap((i) => [
          i.source.location_id,
          BigInt(i.targetLocationId),
        ]),
      );
      const group = randomUUID();
      for (const [index, i] of resolved.entries()) {
        await this.core.location(
          tx,
          i.source.location_id,
          warehouseId,
          LOCATION_PURPOSE.QC,
        );
        await this.core.location(
          tx,
          BigInt(i.targetLocationId),
          warehouseId,
          RETURN_LOCATION_PURPOSE[i.disposition],
        );
        if (i.disposition === ReturnDisposition.RESTOCK)
          await this.core.assertCirculation(
            tx,
            i.source.sku_id,
            i.source.lot_id,
          );
        const metadata: ReturnMetadata = {
          kind: RETURN_METADATA.KIND,
          version: RETURN_METADATA.VERSION,
          event: RETURN_EVENT.QC,
          originalOrderNo: receipt.originalOrderNo!,
          fingerprint: hash,
          operationNo,
          receiptEntryId: i.receiptEntryId,
          disposition: i.disposition,
          note: dto.note,
        };
        const shared = {
          warehouseId,
          skuId: i.source.sku_id,
          lotId: i.source.lot_id,
          referenceTypeId: i.source.reference_type_id,
          referenceId: returnNo,
          referenceLineId: i.source.reference_line_id,
          transactionGroupId: group,
          note: JSON.stringify(metadata),
        };
        await this.core.ledger.recordDualMovementInTransaction(
          tx,
          {
            ...shared,
            locationId: i.source.location_id,
            movementTypeId: await this.movementType(
              tx,
              actor,
              MOVEMENT_TYPE.RETURN_QC_OUT,
              MOVEMENT_DIRECTION.OUT,
            ),
            qtyChange: decimal(i.quantity).negated().toString(),
            entryKey: returnEntryKey(
              warehouseId,
              returnNo,
              LOCATION_PURPOSE.QC,
              operationNo,
              index,
              MOVEMENT_DIRECTION.OUT,
            ),
          },
          {
            ...shared,
            locationId: BigInt(i.targetLocationId),
            movementTypeId: await this.movementType(
              tx,
              actor,
              MOVEMENT_TYPE.RETURN_QC_IN,
              MOVEMENT_DIRECTION.IN,
            ),
            qtyChange: i.quantity,
            entryKey: returnEntryKey(
              warehouseId,
              returnNo,
              LOCATION_PURPOSE.QC,
              operationNo,
              index,
              MOVEMENT_DIRECTION.IN,
            ),
          },
          { actorId: actor },
        );
      }
      return this.view(await this.rows(tx, warehouseId, returnNo));
    });
  }

  async reverse(returnNo: string, dto: ReturnReverseDto) {
    const operationNo = dto.operationNo.trim();
    const hash = fingerprint({ reason: dto.reason.trim() });
    return this.core.write(dto.warehouseId, async (tx, actor) => {
      const warehouseId = BigInt(dto.warehouseId);
      const rows = await this.rows(tx, warehouseId, returnNo);
      const receipt = this.view(rows);
      if (receipt.legacyUnlinked)
        throw new ConflictException('Phiếu cũ chưa liên kết không thể đảo');
      if (this.assertReplay(rows, RETURN_EVENT.REVERSE, hash, operationNo))
        return this.view(rows, true);
      if (
        receipt.status === STATUS.REVERSED ||
        rows.some((r) =>
          (
            [LOCATION_PURPOSE.QC, RETURN_EVENT.DESTROY] as readonly string[]
          ).includes(parseReturnMetadata(r.note)?.event ?? ''),
        )
      )
        throw new ConflictException(
          'Chỉ đảo toàn bộ phiếu chưa QC, chưa hủy vật lý và chưa đảo',
        );
      const received = rows.filter(
        (r) => r.movement_type.code === MOVEMENT_TYPE.RETURN_IN,
      );
      await lockAndAssertLocationsAvailable(
        tx,
        received.map((r) => r.location_id),
      );
      const group = randomUUID();
      for (const entry of received) {
        const metadata: ReturnMetadata = {
          kind: RETURN_METADATA.KIND,
          version: RETURN_METADATA.VERSION,
          event: RETURN_EVENT.REVERSE,
          originalOrderNo: receipt.originalOrderNo!,
          fingerprint: hash,
          operationNo,
          receiptEntryId: entry.id.toString(),
          reason: dto.reason.trim(),
        };
        await this.core.ledger.recordMovementInTransaction(
          tx,
          {
            warehouseId,
            locationId: entry.location_id,
            skuId: entry.sku_id,
            lotId: entry.lot_id,
            movementTypeId: await this.movementType(
              tx,
              actor,
              MOVEMENT_TYPE.RETURN_REVERSE_OUT,
              MOVEMENT_DIRECTION.OUT,
            ),
            referenceTypeId: entry.reference_type_id,
            referenceId: returnNo,
            referenceLineId: entry.reference_line_id,
            qtyChange: entry.qty_change.negated().toString(),
            reversalOfId: entry.id,
            transactionGroupId: group,
            entryKey: returnEntryKey(
              warehouseId,
              returnNo,
              RETURN_EVENT.REVERSE,
              entry.id,
            ),
            note: JSON.stringify(metadata),
          },
          { actorId: actor },
        );
      }
      return this.view(await this.rows(tx, warehouseId, returnNo));
    });
  }

  async destroy(returnNo: string, dto: ReturnDestroyDto) {
    const operationNo = dto.operationNo.trim();
    const items = dto.items
      .map((i) => ({
        stockEntryId: i.stockEntryId,
        quantity: quantity(i.quantity).toString(),
      }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const hash = fingerprint({ reason: dto.reason.trim(), items });
    return this.core.write(dto.warehouseId, async (tx, actor) => {
      const warehouseId = BigInt(dto.warehouseId);
      const rows = await this.rows(tx, warehouseId, returnNo);
      const receipt = this.view(rows);
      if (receipt.legacyUnlinked || receipt.status === STATUS.REVERSED)
        throw new ConflictException(
          'Không hủy hàng từ phiếu chưa liên kết hoặc đã đảo',
        );
      if (this.assertReplay(rows, RETURN_EVENT.DESTROY, hash, operationNo))
        return this.view(rows, true);
      const totals = new Map<string, Prisma.Decimal>();
      const resolved = items.map((i) => {
        const source = rows.find(
          (r) =>
            r.id.toString() === i.stockEntryId &&
            (
              [
                MOVEMENT_TYPE.RETURN_IN,
                MOVEMENT_TYPE.RETURN_QC_IN,
              ] as readonly string[]
            ).includes(r.movement_type.code),
        );
        const metadata = source ? parseReturnMetadata(source.note) : null;
        if (!source || metadata?.disposition !== ReturnDisposition.DAMAGED)
          throw new BadRequestException(
            'Chỉ hủy lượng đã phân loại DAMAGED của phiếu',
          );
        const destroyed = rows
          .filter(
            (r) =>
              r.movement_type.code === MOVEMENT_TYPE.RETURN_DESTROY_OUT &&
              parseReturnMetadata(r.note)?.stockEntryId === i.stockEntryId,
          )
          .reduce((sum, r) => sum.minus(r.qty_change), decimal(0));
        const total = (totals.get(i.stockEntryId) ?? decimal(0)).plus(
          i.quantity,
        );
        if (total.greaterThan(source.qty_change.minus(destroyed)))
          throw new BadRequestException(
            'Số lượng hủy vượt lượng DAMAGED còn lại của phiếu',
          );
        totals.set(i.stockEntryId, total);
        return {
          ...i,
          source,
          receiptEntryId:
            metadata.event === RETURN_EVENT.RECEIVE
              ? source.id.toString()
              : metadata.receiptEntryId,
        };
      });
      await lockAndAssertLocationsAvailable(
        tx,
        resolved.map((i) => i.source.location_id),
      );
      const group = randomUUID();
      for (const [index, i] of resolved.entries()) {
        await this.core.location(
          tx,
          i.source.location_id,
          warehouseId,
          LOCATION_PURPOSE.DAMAGED,
        );
        const metadata: ReturnMetadata = {
          kind: RETURN_METADATA.KIND,
          version: RETURN_METADATA.VERSION,
          event: RETURN_EVENT.DESTROY,
          originalOrderNo: receipt.originalOrderNo!,
          fingerprint: hash,
          operationNo,
          receiptEntryId: i.receiptEntryId,
          stockEntryId: i.stockEntryId,
          reason: dto.reason.trim(),
        };
        await this.core.ledger.recordMovementInTransaction(
          tx,
          {
            warehouseId,
            locationId: i.source.location_id,
            skuId: i.source.sku_id,
            lotId: i.source.lot_id,
            referenceTypeId: i.source.reference_type_id,
            referenceId: returnNo,
            referenceLineId: i.source.reference_line_id,
            movementTypeId: await this.movementType(
              tx,
              actor,
              MOVEMENT_TYPE.RETURN_DESTROY_OUT,
              MOVEMENT_DIRECTION.OUT,
            ),
            transactionGroupId: group,
            qtyChange: decimal(i.quantity).negated().toString(),
            entryKey: returnEntryKey(
              warehouseId,
              returnNo,
              RETURN_EVENT.DESTROY,
              operationNo,
              index,
            ),
            note: JSON.stringify(metadata),
          },
          { actorId: actor },
        );
      }
      return this.view(await this.rows(tx, warehouseId, returnNo));
    });
  }

  async list(query: StockLedgerHistoryQueryDto) {
    const warehouseFilter = listWarehouseFilter(
      this.core.prisma,
      query.warehouseId,
    );
    const page = query.page ?? PAGINATION.FIRST_PAGE,
      limit = query.limit ?? PAGINATION.DEFAULT_PAGE_SIZE;
    const totalRows = await this.core.prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(*) AS total FROM (SELECT reference_id, warehouse_id FROM stock_ledger
      WHERE ${this.listSqlWhere(query)} GROUP BY reference_id, warehouse_id) receipts`;
    const grouped = await this.core.prisma.$queryRaw<
      { reference_id: string; warehouse_id: bigint }[]
    >`
      SELECT reference_id, warehouse_id FROM stock_ledger WHERE ${this.listSqlWhere(query)}
      GROUP BY reference_id, warehouse_id ORDER BY MAX(created_at) DESC, reference_id ASC, warehouse_id ASC
      OFFSET ${(page - 1) * limit} LIMIT ${limit}`;
    const rows = await this.core.prisma.stock_ledger.findMany({
      where: {
        ...warehouseFilter,
        reference_type: { code: REFERENCE_TYPE.CUSTOMER_RETURN },
        reference_id: { in: grouped.map((g) => g.reference_id) },
      },
      include: RETURN_RECEIPT_INCLUDE,
      orderBy: { id: SORT_ORDER.ASC },
    });
    const total = Number(totalRows[0]?.total ?? 0);
    return {
      items: grouped.map((g) =>
        this.view(
          rows.filter(
            (r) =>
              r.reference_id === g.reference_id &&
              r.warehouse_id === g.warehouse_id,
          ),
        ),
      ),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  private listSqlWhere(query: StockLedgerHistoryQueryDto) {
    const contains = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`;
    const parts = [
      listWarehouseSql(this.core.prisma, query.warehouseId),
      Prisma.sql`reference_type_id IN (SELECT id FROM reference_types WHERE code=${REFERENCE_TYPE.CUSTOMER_RETURN})`,
      Prisma.sql`movement_type_id IN (SELECT id FROM movement_types WHERE code=${MOVEMENT_TYPE.RETURN_IN})`,
    ];
    if (query.skuId) parts.push(Prisma.sql`sku_id = ${BigInt(query.skuId)}`);
    if (query.lotId) parts.push(Prisma.sql`lot_id = ${BigInt(query.lotId)}`);
    if (query.locationId)
      parts.push(Prisma.sql`location_id = ${BigInt(query.locationId)}`);
    if (query.referenceId)
      parts.push(Prisma.sql`reference_id ILIKE ${contains(query.referenceId)}`);
    const dates = dateFilter(query as OperationQueryDto);
    if (dates.gte) parts.push(Prisma.sql`created_at >= ${dates.gte}`);
    if (dates.lte) parts.push(Prisma.sql`created_at <= ${dates.lte}`);
    if (query.search) {
      const search = contains(query.search.trim());
      parts.push(
        Prisma.sql`(reference_id ILIKE ${search} OR note ILIKE ${search} OR sku_id IN (SELECT id FROM skus WHERE sku_code ILIKE ${search}))`,
      );
    }
    return Prisma.join(parts, ' AND ');
  }
}
