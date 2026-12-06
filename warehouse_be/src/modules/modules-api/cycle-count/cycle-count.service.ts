import { assertAssignment } from '../operations/operation-assignment.service';
import {
  AUDIT_USER_SELECT,
  CYCLE_COUNT_INCLUDE,
  LOCATION_TYPE,
  MOVEMENT_DIRECTION,
  MOVEMENT_TYPE,
  REFERENCE_TYPE,
  SORT_ORDER,
  STATUS,
} from '../../../common/constant';

import {
  dateFilter,
  OperationQueryDto,
} from '../operations/dto/operation-query.dto';
import { ListCycleCountsDto } from './dto/list-cycle-counts.dto';
import {
  assertWarehouseScope,
  listWarehouseFilter,
} from '../operations/warehouse-scope';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { validateForPersistence } from '../../../common/validation';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { InventoryLedgerService } from '../inventory/inventory-ledger.service';
import { lockAndAssertLocationsAvailable } from './cycle-count-location-lock.helper';
import { StartCycleCountDto } from './dto/start-cycle-count.dto';
import { SubmitCycleCountDto } from './dto/submit-cycle-count.dto';
import {
  CreateCycleCountItemPersistenceDto,
  CreateCycleCountLocationLockPersistenceDto,
  CreateCycleCountSessionPersistenceDto,
} from './validation/cycle-count-create-persistence.dto';
import {
  CreateInventoryAdjustmentPersistenceDto,
  UpdateCycleCountItemPersistenceDto,
  UpdateCycleCountSessionPersistenceDto,
  UpdateInventoryAdjustmentPersistenceDto,
} from './validation/cycle-count-submit-persistence.dto';

type CycleCountRecord = Prisma.cycle_count_sessionsGetPayload<{
  include: typeof CYCLE_COUNT_INCLUDE;
}>;

type AuditUser = {
  id: bigint;
  full_name: string | null;
  username: string | null;
  email: string;
};

function auditUserName(
  user: AuditUser | undefined,
  fallbackId?: bigint | null,
) {
  return (
    user?.full_name?.trim() ||
    user?.username?.trim() ||
    user?.email ||
    fallbackId?.toString() ||
    '—'
  );
}

@Injectable()
export class CycleCountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: InventoryLedgerService,
  ) {}

  async list(query: ListCycleCountsDto) {
    const where: Prisma.cycle_count_sessionsWhereInput = {
      ...listWarehouseFilter(this.prisma, query.warehouseId),
      ...(query.status ? { status: query.status } : {}),
      ...(query.locationId ? { location_id: BigInt(query.locationId) } : {}),
      ...(query.fromDate || query.toDate
        ? { created_at: dateFilter(query as unknown as OperationQueryDto) }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.cycle_count_sessions.count({ where }),
      this.prisma.cycle_count_sessions.findMany({
        where,
        include: {
          creator: { select: AUDIT_USER_SELECT },
          updater: { select: AUDIT_USER_SELECT },
          location: true,
          adjustment: {
            include: {
              creator: { select: AUDIT_USER_SELECT },
              updater: { select: AUDIT_USER_SELECT },
            },
          },
          _count: { select: { items: true } },
        },
        orderBy: [{ created_at: SORT_ORDER.DESC }, { id: SORT_ORDER.DESC }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return {
      items: rows.map((s) => ({
        id: s.id.toString(),
        warehouseId: s.warehouse_id.toString(),
        locationId: s.location_id.toString(),
        locationCode: s.location.code,
        status: s.status,
        itemCount: s._count.items,
        createdBy: s.created_by.toString(),
        createdByName: auditUserName(s.creator),
        updatedBy: s.updated_by.toString(),
        updatedByName: auditUserName(s.updater),
        createdAt: s.created_at,
        updatedAt: s.updated_at,
        adjustment: s.adjustment
          ? {
              id: s.adjustment.id.toString(),
              status: s.adjustment.status,
              createdBy: s.adjustment.created_by.toString(),
              createdByName: auditUserName(s.adjustment.creator),
              updatedBy: s.adjustment.updated_by.toString(),
              updatedByName: auditUserName(s.adjustment.updater),
              createdAt: s.adjustment.created_at,
              updatedAt: s.adjustment.updated_at,
            }
          : null,
      })),
      pagination: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit) || 1,
      },
    };
  }

  async cancel(id: string, warehouseId: string) {
    assertWarehouseScope(this.prisma, BigInt(warehouseId));
    const actorId = this.prisma.currentActorId();
    const session = await this.prisma.withActor(actorId, async (tx) => {
      await tx.$queryRaw`SELECT id FROM cycle_count_sessions WHERE id = ${BigInt(id)} FOR UPDATE`;
      const current = await tx.cycle_count_sessions.findFirst({
        where: { id: BigInt(id), warehouse_id: BigInt(warehouseId) },
        include: CYCLE_COUNT_INCLUDE,
      });
      if (!current) throw new NotFoundException('Cycle count was not found');
      if (current.status !== STATUS.IN_PROGRESS)
        throw new ConflictException('Chỉ hủy đợt kiểm kê đang thực hiện');
      const data = validateForPersistence(
        UpdateCycleCountSessionPersistenceDto,
        { id: current.id, status: STATUS.CANCELLED, actorId },
      );
      await tx.cycle_count_sessions.update({
        where: { id: current.id },
        data: { status: data.status, updated_by: actorId },
      });
      await tx.cycle_count_location_locks.deleteMany({
        where: { cycle_count_id: current.id },
      });
      return tx.cycle_count_sessions.findUniqueOrThrow({
        where: { id: current.id },
        include: CYCLE_COUNT_INCLUDE,
      });
    });
    return this.toResponse(session);
  }

  async start(dto: StartCycleCountDto) {
    const actorId = this.prisma.currentActorId();
    const warehouseId = BigInt(dto.warehouseId);
    const scopeLocationId = BigInt(dto.locationId);
    assertWarehouseScope(this.prisma, warehouseId);

    const session = await this.prisma.withActor(actorId, async (tx) => {
      const warehouse = await tx.warehouses.findUnique({
        where: { id: warehouseId },
        select: { id: true, status: true },
      });
      if (!warehouse || warehouse.status !== STATUS.ACTIVE) {
        throw new NotFoundException(
          `Active warehouse #${dto.warehouseId} was not found`,
        );
      }

      const scope = await tx.locations.findFirst({
        where: {
          id: scopeLocationId,
          warehouse_id: warehouseId,
          is_active: true,
        },
        select: { id: true, location_type: true },
      });
      if (!scope) {
        throw new NotFoundException(
          `Active location #${dto.locationId} was not found in warehouse #${dto.warehouseId}`,
        );
      }
      if (
        scope.location_type !== LOCATION_TYPE.ZONE &&
        scope.location_type !== LOCATION_TYPE.BIN
      ) {
        throw new BadRequestException(
          'Cycle counts can only start at a ZONE or a BIN',
        );
      }

      // Lock the scope first so a new descendant cannot be attached while the
      // active descendant locations and their inventory are being snapshotted.
      await lockAndAssertLocationsAvailable(tx, [scope.id]);

      let activeLocations = await tx.locations.findMany({
        where: { warehouse_id: warehouseId, is_active: true },
        select: {
          id: true,
          parent_id: true,
          location_type: true,
          code: true,
          full_path: true,
        },
      });

      let scopedLocations = this.findScopedLocations(activeLocations, scope.id);
      const lockedIds = new Set<string>([scope.id.toString()]);

      // Descendants can be added below an existing aisle/rack. Lock and refresh
      // until the tree is stable; the locks then prevent further child inserts
      // through their parent foreign keys until this transaction commits.
      while (true) {
        const missingIds = scopedLocations
          .map(({ id }) => id)
          .filter((id) => !lockedIds.has(id.toString()));
        await lockAndAssertLocationsAvailable(tx, missingIds);
        missingIds.forEach((id) => lockedIds.add(id.toString()));

        activeLocations = await tx.locations.findMany({
          where: { warehouse_id: warehouseId, is_active: true },
          select: {
            id: true,
            parent_id: true,
            location_type: true,
            code: true,
            full_path: true,
          },
        });
        const refreshed = this.findScopedLocations(activeLocations, scope.id);
        const hasUnlockedDescendant = refreshed.some(
          ({ id }) => !lockedIds.has(id.toString()),
        );
        scopedLocations = refreshed;
        if (!hasUnlockedDescendant) break;
      }

      const binIds = scopedLocations
        .filter(({ location_type }) => location_type === LOCATION_TYPE.BIN)
        .map(({ id }) => id);
      if (binIds.length === 0) {
        throw new BadRequestException(
          'The selected location has no active BIN locations to count',
        );
      }

      const sessionData = validateForPersistence(
        CreateCycleCountSessionPersistenceDto,
        {
          warehouseId,
          locationId: scope.id,
          status: STATUS.IN_PROGRESS,
          actorId,
        },
      );
      const created = await tx.cycle_count_sessions.create({
        data: {
          warehouse_id: sessionData.warehouseId,
          location_id: sessionData.locationId,
          status: sessionData.status,
          created_by: sessionData.actorId,
          updated_by: sessionData.actorId,
        },
        select: { id: true },
      });

      const locationLockIds = scopedLocations.map(({ id }) => id);
      await tx.cycle_count_location_locks.createMany({
        data: locationLockIds.map((locationId) => {
          const lockData = validateForPersistence(
            CreateCycleCountLocationLockPersistenceDto,
            { cycleCountId: created.id, locationId, actorId },
          );
          return {
            cycle_count_id: lockData.cycleCountId,
            location_id: lockData.locationId,
            created_by: lockData.actorId,
            updated_by: lockData.actorId,
          };
        }),
      });

      const inventoryRows = await tx.inventory.findMany({
        where: { warehouse_id: warehouseId, location_id: { in: binIds } },
        select: {
          id: true,
          location_id: true,
          sku_id: true,
          lot_id: true,
          qty_on_hand: true,
          is_blocked: true,
          version: true,
        },
        orderBy: [
          { location_id: SORT_ORDER.ASC },
          { sku_id: SORT_ORDER.ASC },
          { lot_id: SORT_ORDER.ASC },
        ],
      });

      if (inventoryRows.some((i) => i.is_blocked))
        throw new ConflictException(
          'Phạm vi có dòng tồn đang chờ duyệt sai lệch; xử lý yêu cầu điều chỉnh trước khi kiểm kê',
        );
      if (inventoryRows.length > 0) {
        await tx.cycle_count_items.createMany({
          data: inventoryRows.map((inventory) => {
            const itemData = validateForPersistence(
              CreateCycleCountItemPersistenceDto,
              {
                cycleCountId: created.id,
                inventoryId: inventory.id,
                locationId: inventory.location_id,
                skuId: inventory.sku_id,
                lotId: inventory.lot_id,
                systemQuantity: inventory.qty_on_hand.toString(),
                systemVersion: inventory.version,
                actorId,
              },
            );
            return {
              cycle_count_id: itemData.cycleCountId,
              inventory_id: itemData.inventoryId,
              location_id: itemData.locationId,
              sku_id: itemData.skuId,
              lot_id: itemData.lotId ?? null,
              system_quantity: new Prisma.Decimal(itemData.systemQuantity),
              system_version: itemData.systemVersion,
              created_by: itemData.actorId,
              updated_by: itemData.actorId,
            };
          }),
        });
      }

      return tx.cycle_count_sessions.findUniqueOrThrow({
        where: { id: created.id },
        include: CYCLE_COUNT_INCLUDE,
      });
    });

    return this.toResponse(session);
  }

  async findOne(id: string, warehouseId: string) {
    assertWarehouseScope(this.prisma, BigInt(warehouseId));
    const session = await this.prisma.cycle_count_sessions.findFirst({
      where: {
        id: BigInt(id),
        warehouse_id: BigInt(warehouseId),
      },
      include: CYCLE_COUNT_INCLUDE,
    });
    if (!session) {
      throw new NotFoundException('Cycle count was not found');
    }
    return this.toResponse(session);
  }

  async submit(id: string, dto: SubmitCycleCountDto) {
    const actorId = this.prisma.currentActorId();
    const sessionId = BigInt(id);
    const warehouseId = BigInt(dto.warehouseId);
    assertWarehouseScope(this.prisma, warehouseId);

    const session = await this.prisma.withActor(actorId, async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`wms-operations:${warehouseId}`}, 0))::text`;
      await tx.$queryRaw`
        SELECT id
        FROM "public"."cycle_count_sessions"
        WHERE id = ${sessionId}
        FOR UPDATE
      `;

      const current = await tx.cycle_count_sessions.findFirst({
        where: { id: sessionId, warehouse_id: warehouseId },
        include: CYCLE_COUNT_INCLUDE,
      });
      if (!current) {
        throw new NotFoundException('Cycle count was not found');
      }
      await assertAssignment(tx, 'COUNT', current.id, actorId, false);
      if (current.status !== STATUS.IN_PROGRESS) {
        throw new ConflictException(
          `Cycle count cannot be submitted while its status is ${current.status}`,
        );
      }

      const submittedIds = dto.items.map(({ itemId }) => itemId);
      const submittedIdSet = new Set(submittedIds);
      if (submittedIdSet.size !== submittedIds.length) {
        throw new BadRequestException('Cycle count item IDs must be unique');
      }
      if (
        submittedIds.length !== current.items.length ||
        current.items.some((item) => !submittedIdSet.has(item.id.toString()))
      ) {
        throw new BadRequestException(
          'Submit one counted quantity for every item in the cycle count',
        );
      }

      const locationIds = [
        ...new Set(current.items.map(({ location_id }) => location_id)),
      ];
      const activeLocks = await tx.cycle_count_location_locks.findMany({
        where: {
          cycle_count_id: current.id,
          location_id: { in: locationIds },
        },
        select: { location_id: true },
      });
      if (activeLocks.length !== locationIds.length) {
        throw new ConflictException(
          'One or more counted locations are no longer locked',
        );
      }

      const inputById = new Map(
        dto.items.map((entry) => [entry.itemId, entry.countedQuantity]),
      );
      let hasVariance = false;
      for (const item of current.items) {
        const inventory = await tx.inventory.findUnique({
          where: { id: item.inventory_id },
          select: { version: true },
        });
        if (!inventory || inventory.version !== item.system_version) {
          throw new ConflictException(
            `Inventory for cycle count item #${item.id} changed after the count started`,
          );
        }

        const countedQuantity = new Prisma.Decimal(
          inputById.get(item.id.toString())!.toString(),
        );
        const variance = countedQuantity.minus(item.system_quantity);
        hasVariance ||= !variance.isZero();

        const itemData = validateForPersistence(
          UpdateCycleCountItemPersistenceDto,
          {
            id: item.id,
            countedQuantity: countedQuantity.toString(),
            variance: variance.toString(),
            actorId,
          },
        );
        await tx.cycle_count_items.update({
          where: { id: itemData.id },
          data: {
            counted_quantity: new Prisma.Decimal(itemData.countedQuantity),
            variance: new Prisma.Decimal(itemData.variance),
            updated_by: itemData.actorId,
          },
        });
      }

      if (hasVariance) {
        const adjustmentData = validateForPersistence(
          CreateInventoryAdjustmentPersistenceDto,
          { cycleCountId: current.id, status: STATUS.PENDING, actorId },
        );
        await tx.inventory_adjustments.create({
          data: {
            cycle_count_id: adjustmentData.cycleCountId,
            status: adjustmentData.status,
            created_by: adjustmentData.actorId,
            updated_by: adjustmentData.actorId,
          },
        });
      } else {
        await tx.cycle_count_location_locks.deleteMany({
          where: { cycle_count_id: current.id },
        });
      }

      const sessionData = validateForPersistence(
        UpdateCycleCountSessionPersistenceDto,
        {
          id: current.id,
          status: hasVariance ? STATUS.PENDING_APPROVAL : STATUS.COMPLETED,
          actorId,
        },
      );
      const updated = await tx.cycle_count_sessions.update({
        where: { id: sessionData.id },
        data: {
          status: sessionData.status,
          updated_by: sessionData.actorId,
        },
      });

      return tx.cycle_count_sessions.findUniqueOrThrow({
        where: { id: updated.id },
        include: CYCLE_COUNT_INCLUDE,
      });
    });

    return this.toResponse(session);
  }

  async approve(id: string) {
    const actorId = this.prisma.currentActorId();
    const sessionId = BigInt(id);

    const session = await this.prisma.withActor(actorId, async (tx) => {
      await tx.$queryRaw`
        SELECT id
        FROM "public"."cycle_count_sessions"
        WHERE id = ${sessionId}
        FOR UPDATE
      `;

      const current = await tx.cycle_count_sessions.findUnique({
        where: { id: sessionId },
        include: CYCLE_COUNT_INCLUDE,
      });
      if (!current) {
        throw new NotFoundException('Cycle count was not found');
      }

      // Nguyên tắc 6 / BF-04: Người tạo đợt kiểm kê không được tự duyệt chênh lệch
      assertWarehouseScope(this.prisma, current.warehouse_id);
      const assignment = await tx.operation_assignments.findUnique({
        where: {
          document_type_document_id: {
            document_type: 'COUNT',
            document_id: sessionId,
          },
        },
      });
      if (
        assignment?.assigned_to === actorId ||
        current.created_by === actorId ||
        current.adjustment?.created_by === actorId
      ) {
        throw new ForbiddenException(
          'Người tạo đợt kiểm kê không được tự duyệt chênh lệch kho',
        );
      }

      if (
        current.status !== STATUS.PENDING_APPROVAL ||
        !current.adjustment ||
        current.adjustment.status !== STATUS.PENDING
      ) {
        throw new ConflictException(
          `Cycle count adjustment cannot be approved while its status is ${current.status}`,
        );
      }

      // Đảm bảo các ô kệ vẫn đang bị khóa
      const locationIds = [
        ...new Set(current.items.map(({ location_id }) => location_id)),
      ];
      const activeLocks = await tx.cycle_count_location_locks.findMany({
        where: {
          cycle_count_id: current.id,
          location_id: { in: locationIds },
        },
        select: { location_id: true },
      });
      if (activeLocks.length !== locationIds.length) {
        throw new ConflictException(
          'One or more counted locations are no longer locked',
        );
      }

      // Upsert reference_types ADJUSTMENT
      const refAdjustment = await tx.reference_types.upsert({
        where: { code: REFERENCE_TYPE.ADJUSTMENT },
        update: {},
        create: {
          code: REFERENCE_TYPE.ADJUSTMENT,
          name: 'Phiếu điều chỉnh kiểm kê',
          description: 'Điều chỉnh tồn kho sau kiểm kê',
          created_by: actorId,
          updated_by: actorId,
        },
      });

      // Upsert movement_types ADJUST_IN & ADJUST_OUT
      const moveAdjustIn = await tx.movement_types.upsert({
        where: { code: MOVEMENT_TYPE.ADJUST_IN },
        update: {},
        create: {
          code: MOVEMENT_TYPE.ADJUST_IN,
          name: 'Điều chỉnh tăng kiểm kê',
          direction: MOVEMENT_DIRECTION.IN,
          description: 'Tăng tồn kho sau kiểm kê',
          created_by: actorId,
          updated_by: actorId,
        },
      });

      const moveAdjustOut = await tx.movement_types.upsert({
        where: { code: MOVEMENT_TYPE.ADJUST_OUT },
        update: {},
        create: {
          code: MOVEMENT_TYPE.ADJUST_OUT,
          name: 'Điều chỉnh giảm kiểm kê',
          direction: MOVEMENT_DIRECTION.OUT,
          description: 'Giảm tồn kho sau kiểm kê',
          created_by: actorId,
          updated_by: actorId,
        },
      });

      const transactionGroupId = randomUUID();

      // Ghi nhận bút toán điều chỉnh cho từng item có chênh lệch
      for (const item of current.items) {
        if (!item.variance || item.variance.isZero()) continue;

        // Kiểm tra phiên bản tồn kho không thay đổi trong lúc chờ duyệt
        const inventory = await tx.inventory.findUnique({
          where: { id: item.inventory_id },
          select: { version: true },
        });
        if (!inventory || inventory.version !== item.system_version) {
          throw new ConflictException(
            `Inventory for cycle count item #${item.id} changed after the count started`,
          );
        }

        const isIncrease = item.variance.isPositive();
        const movementTypeId = isIncrease ? moveAdjustIn.id : moveAdjustOut.id;

        await this.ledger.recordMovementInTransaction(
          tx,
          {
            warehouseId: current.warehouse_id,
            locationId: item.location_id,
            skuId: item.sku_id,
            lotId: item.lot_id ?? null,
            movementTypeId,
            referenceTypeId: refAdjustment.id,
            referenceId: current.adjustment.id.toString(),
            referenceLineId: item.id.toString(),
            qtyChange: item.variance.toString(),
            transactionGroupId,
            entryKey: `CYCLE_COUNT_ADJUST:${current.id}:${item.id}`,
            note: `Cycle count #${current.id} variance adjustment`,
          },
          { actorId },
        );
      }

      // Cập nhật trạng thái phiếu điều chỉnh sang APPROVED
      const adjustmentData = validateForPersistence(
        UpdateInventoryAdjustmentPersistenceDto,
        {
          id: current.adjustment.id,
          status: STATUS.APPROVED,
          actorId,
        },
      );
      await tx.inventory_adjustments.update({
        where: { id: adjustmentData.id },
        data: {
          status: adjustmentData.status,
          updated_by: adjustmentData.actorId,
        },
      });

      // Cập nhật trạng thái phiên kiểm kê sang COMPLETED
      const sessionData = validateForPersistence(
        UpdateCycleCountSessionPersistenceDto,
        {
          id: current.id,
          status: STATUS.COMPLETED,
          actorId,
        },
      );
      await tx.cycle_count_sessions.update({
        where: { id: sessionData.id },
        data: {
          status: sessionData.status,
          updated_by: sessionData.actorId,
        },
      });

      // Mở khóa các vị trí sau khi duyệt hoàn tất
      await tx.cycle_count_location_locks.deleteMany({
        where: { cycle_count_id: current.id },
      });

      return tx.cycle_count_sessions.findUniqueOrThrow({
        where: { id: current.id },
        include: CYCLE_COUNT_INCLUDE,
      });
    });

    return this.toResponse(session);
  }

  async reject(id: string) {
    const actorId = this.prisma.currentActorId();
    const sessionId = BigInt(id);

    const session = await this.prisma.withActor(actorId, async (tx) => {
      await tx.$queryRaw`
        SELECT id
        FROM "public"."cycle_count_sessions"
        WHERE id = ${sessionId}
        FOR UPDATE
      `;

      const current = await tx.cycle_count_sessions.findUnique({
        where: { id: sessionId },
        include: CYCLE_COUNT_INCLUDE,
      });
      if (!current) {
        throw new NotFoundException('Cycle count was not found');
      }

      assertWarehouseScope(this.prisma, current.warehouse_id);
      if (
        current.created_by === actorId ||
        current.adjustment?.created_by === actorId
      ) {
        throw new ForbiddenException(
          'Người tạo đợt kiểm kê không được tự từ chối/duyệt chênh lệch kho',
        );
      }

      if (
        current.status !== STATUS.PENDING_APPROVAL ||
        !current.adjustment ||
        current.adjustment.status !== STATUS.PENDING
      ) {
        throw new ConflictException(
          `Cycle count adjustment cannot be rejected while its status is ${current.status}`,
        );
      }

      const adjustmentData = validateForPersistence(
        UpdateInventoryAdjustmentPersistenceDto,
        {
          id: current.adjustment.id,
          status: STATUS.REJECTED,
          actorId,
        },
      );
      await tx.inventory_adjustments.update({
        where: { id: adjustmentData.id },
        data: {
          status: adjustmentData.status,
          updated_by: adjustmentData.actorId,
        },
      });

      const sessionData = validateForPersistence(
        UpdateCycleCountSessionPersistenceDto,
        {
          id: current.id,
          status: STATUS.REJECTED,
          actorId,
        },
      );
      await tx.cycle_count_sessions.update({
        where: { id: sessionData.id },
        data: {
          status: sessionData.status,
          updated_by: sessionData.actorId,
        },
      });

      await tx.cycle_count_location_locks.deleteMany({
        where: { cycle_count_id: current.id },
      });

      return tx.cycle_count_sessions.findUniqueOrThrow({
        where: { id: current.id },
        include: CYCLE_COUNT_INCLUDE,
      });
    });

    return this.toResponse(session);
  }

  private findScopedLocations<
    T extends { id: bigint; parent_id: bigint | null },
  >(locations: T[], scopeId: bigint): T[] {
    const childrenByParent = new Map<string, T[]>();
    const locationsById = new Map(
      locations.map((location) => [location.id.toString(), location]),
    );
    for (const location of locations) {
      if (!location.parent_id) continue;
      const key = location.parent_id.toString();
      const children = childrenByParent.get(key) ?? [];
      children.push(location);
      childrenByParent.set(key, children);
    }

    const scoped: T[] = [];
    const visited = new Set<string>();
    const queue = [scopeId];
    while (queue.length > 0) {
      const parentId = queue.shift()!;
      const key = parentId.toString();
      if (visited.has(key)) continue;
      visited.add(key);
      const current = locationsById.get(key);
      if (current) scoped.push(current);
      for (const child of childrenByParent.get(key) ?? []) {
        queue.push(child.id);
      }
    }
    return scoped;
  }

  private toResponse(session: CycleCountRecord) {
    return {
      id: session.id.toString(),
      warehouseId: session.warehouse_id.toString(),
      locationId: session.location_id.toString(),
      status: session.status,
      createdBy: session.created_by.toString(),
      createdByName: auditUserName(session.creator),
      updatedBy: session.updated_by.toString(),
      updatedByName: auditUserName(session.updater),
      createdAt: session.created_at,
      updatedAt: session.updated_at,
      location: {
        id: session.location.id.toString(),
        code: session.location.code,
        locationType: session.location.location_type,
        fullPath: session.location.full_path,
      },
      items: session.items.map((item) => ({
        id: item.id.toString(),
        inventoryId: item.inventory_id.toString(),
        locationId: item.location_id.toString(),
        locationCode: item.location.code,
        skuId: item.sku_id.toString(),
        skuCode: item.sku.sku_code,
        skuName: item.sku.name,
        lotId: item.lot_id?.toString() ?? null,
        lotNo: item.lot?.lot_no ?? null,
        systemQuantity: item.system_quantity.toNumber(),
        systemVersion: item.system_version,
        countedQuantity: item.counted_quantity?.toNumber() ?? null,
        variance: item.variance?.toNumber() ?? null,
      })),
      adjustment: session.adjustment
        ? {
            id: session.adjustment.id.toString(),
            status: session.adjustment.status,
            createdBy: session.adjustment.created_by?.toString(),
            createdByName: auditUserName(
              session.adjustment.creator,
              session.adjustment.created_by,
            ),
            updatedBy: session.adjustment.updated_by?.toString(),
            updatedByName: auditUserName(
              session.adjustment.updater,
              session.adjustment.updated_by,
            ),
            createdAt: session.adjustment.created_at,
            updatedAt: session.adjustment.updated_at,
          }
        : null,
    };
  }
}
