import { STATUS, PERMISSION, REFERENCE_TYPE } from '../../../common/constant';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationsCoreService, Tx } from './operations-core.service';
import {
  assertPickingReadyForApproval,
  pickingLocationConflicts,
} from './picking-location-access';

export const documentPermissions = {
  INBOUND: PERMISSION.INBOUND.RECEIVE,
  OUTBOUND: PERMISSION.OUTBOUND.PICK,
  PUTAWAY: PERMISSION.PUTAWAY.CONFIRM,
  TRANSFER: PERMISSION.TRANSFER.EXECUTE,
  COUNT: PERMISSION.STOCK.ADJUST,
} as const;
export type OperationDocumentType = keyof typeof documentPermissions;

export async function userCanOperate(
  tx: Tx,
  userId: bigint,
  warehouseId: bigint,
  permission: string,
) {
  return Boolean(
    await tx.user_roles.findFirst({
      where: {
        user_id: userId,
        is_active: true,
        user: { status: STATUS.ACTIVE, is_deleted: false },
        role: {
          is_active: true,
          role_permissions: {
            some: { permission: { code: permission, is_active: true } },
          },
        },
        OR: [{ warehouse_id: warehouseId }, { warehouse_id: null }],
        AND: [
          { OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }] },
        ],
      },
    }),
  );
}

/** Once assigned, the document requires independent approval and execution by its assignee. */
export async function assertAssignment(
  tx: Tx,
  type: OperationDocumentType,
  id: bigint,
  actor: bigint,
  approval = true,
  enforceAssignee = true,
  required = false,
) {
  const assignment = await tx.operation_assignments.findUnique({
    where: {
      document_type_document_id: { document_type: type, document_id: id },
    },
  });
  if (!assignment) {
    if (required)
      throw new ConflictException(
        'Cần phân công và được quản lý duyệt trước khi lấy hàng.',
      );
    return; // Other operations retain their existing permission-based workflow.
  }
  if (enforceAssignee && assignment.assigned_to !== actor)
    throw new ForbiddenException(
      'Phiếu đã giao cho nhân viên khác; cần quản lý phân công lại',
    );
  if (approval && assignment.status !== STATUS.APPROVED)
    throw new ConflictException('Phân công chưa được quản lý duyệt');
  if (
    !(await userCanOperate(
      tx,
      assignment.assigned_to,
      assignment.warehouse_id,
      documentPermissions[type],
    ))
  )
    throw new ForbiddenException('Nhân viên không còn quyền thực hiện tại kho');
}

@Injectable()
export class OperationAssignmentService {
  constructor(private readonly core: OperationsCoreService) {}
  async document(
    tx: Tx,
    type: OperationDocumentType,
    id: bigint,
    warehouseId: bigint,
    requireOpen = true,
  ) {
    const where = { id, warehouse_id: warehouseId };
    const document =
      type === 'INBOUND'
        ? await tx.receipts.findFirst({ where })
        : type === REFERENCE_TYPE.OUTBOUND
          ? await tx.outbound_orders.findFirst({ where })
          : type === 'COUNT'
            ? await tx.cycle_count_sessions.findFirst({ where })
            : await tx.movement_tasks.findFirst({
                where: { ...where, kind: type },
              });
    if (!document)
      throw new NotFoundException('Chứng từ không thuộc kho đã chọn');
    if (
      requireOpen &&
      new Set<string>([
        STATUS.CONFIRMED,
        STATUS.SHIPPED,
        STATUS.COMPLETED,
        STATUS.CANCELLED,
        STATUS.REJECTED,
      ]).has(document.status)
    )
      throw new ConflictException(
        'Chứng từ đã kết thúc; không thể thay đổi phân công',
      );
    return document;
  }
  async detail(type: OperationDocumentType, id: number, warehouseId: number) {
    this.core.scope(BigInt(warehouseId));
    const document = await this.document(
      this.core.prisma,
      type,
      BigInt(id),
      BigInt(warehouseId),
      false,
    );
    const assignment = await this.core.prisma.operation_assignments.findUnique({
      where: {
        document_type_document_id: {
          document_type: type,
          document_id: BigInt(id),
        },
      },
    });
    if (assignment && assignment.warehouse_id !== BigInt(warehouseId))
      throw new ForbiddenException('Không có quyền trên kho của phân công');
    const candidates = await this.core.prisma.users.findMany({
      where: {
        is_deleted: false,
        status: STATUS.ACTIVE,
        user_roles: {
          some: {
            is_active: true,
            OR: [{ warehouse_id: BigInt(warehouseId) }, { warehouse_id: null }],
            AND: [
              {
                OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
              },
            ],
            role: {
              is_active: true,
              role_permissions: {
                some: {
                  permission: {
                    code: documentPermissions[type],
                    is_active: true,
                  },
                },
              },
            },
          },
        },
      },
      select: { id: true, full_name: true, username: true },
      orderBy: { full_name: 'asc' },
    });
    const reviewer = assignment?.approved_by
      ? await this.core.prisma.users.findUnique({
          where: { id: assignment.approved_by },
          select: { full_name: true, username: true },
        })
      : null;
    const validCandidates =
      'destination_warehouse_id' in document &&
      document.destination_warehouse_id
        ? (
            await Promise.all(
              candidates.map(async (user) =>
                (await userCanOperate(
                  this.core.prisma,
                  user.id,
                  document.destination_warehouse_id!,
                  PERMISSION.TRANSFER.EXECUTE,
                ))
                  ? user
                  : null,
              ),
            )
          ).filter((user): user is NonNullable<typeof user> => user !== null)
        : candidates;
    return {
      assignment,
      candidates: validCandidates,
      reviewer,
      documentCreatedBy: document.created_by,
      pickingConflicts:
        type === REFERENCE_TYPE.OUTBOUND
          ? await pickingLocationConflicts(this.core.prisma, BigInt(id))
          : [],
    };
  }
  assign(
    type: OperationDocumentType,
    id: number,
    warehouseId: number,
    assignee: number,
  ) {
    return this.core.write(warehouseId, async (tx, actor) => {
      if (actor === BigInt(assignee))
        throw new ForbiddenException('Không được tự phân công cho chính mình.');
      if (
        !(await userCanOperate(
          tx,
          actor,
          BigInt(warehouseId),
          PERMISSION.OPERATION.APPROVE,
        ))
      )
        throw new ForbiddenException(
          'Chỉ quản lý có quyền tại kho được giao phiếu cho người khác.',
        );
      const document = await this.document(
        tx,
        type,
        BigInt(id),
        BigInt(warehouseId),
      );
      if (type === REFERENCE_TYPE.OUTBOUND) {
        const activeTask = await tx.pick_tasks.findUnique({
          where: { order_id: BigInt(id) },
        });
        if (
          activeTask?.status === STATUS.IN_PROGRESS &&
          (activeTask.assigned_to ?? activeTask.updated_by) !== BigInt(assignee)
        )
          throw new ConflictException(
            'Lệnh đang lấy hàng; không đổi nhân viên giữa chừng. Hoàn tất hoặc hủy lệnh trước.',
          );
        if (activeTask)
          await tx.pick_tasks.update({
            where: { id: activeTask.id },
            data: { assigned_to: BigInt(assignee), updated_by: actor },
          });
      }
      if (
        'destination_warehouse_id' in document &&
        document.destination_warehouse_id &&
        !(await userCanOperate(
          tx,
          BigInt(assignee),
          document.destination_warehouse_id,
          PERMISSION.TRANSFER.EXECUTE,
        ))
      )
        throw new BadRequestException(
          'Nhân viên chưa có quyền thực hiện tại kho đích',
        );
      if (
        !(await userCanOperate(
          tx,
          BigInt(assignee),
          BigInt(warehouseId),
          documentPermissions[type],
        ))
      )
        throw new BadRequestException(
          'Nhân viên chưa có quyền hoặc không thuộc kho này',
        );
      const data = {
        assigned_to: BigInt(assignee),
        status: STATUS.PENDING_APPROVAL,
        approved_by: null,
        approved_at: null,
        updated_by: actor,
      };
      return tx.operation_assignments.upsert({
        where: {
          document_type_document_id: {
            document_type: type,
            document_id: BigInt(id),
          },
        },
        update: data,
        create: {
          ...data,
          warehouse_id: BigInt(warehouseId),
          document_type: type,
          document_id: BigInt(id),
          created_by: actor,
        },
      });
    });
  }
  review(
    type: OperationDocumentType,
    id: number,
    warehouseId: number,
    approve: boolean,
  ) {
    return this.core.write(warehouseId, async (tx, actor) => {
      const document = await this.document(
        tx,
        type,
        BigInt(id),
        BigInt(warehouseId),
      );
      if (
        'destination_warehouse_id' in document &&
        document.destination_warehouse_id &&
        !(await userCanOperate(
          tx,
          actor,
          document.destination_warehouse_id,
          PERMISSION.OPERATION.APPROVE,
        ))
      )
        throw new ForbiddenException(
          'Cần quyền duyệt ở cả kho nguồn và kho đích',
        );
      const assignment = await tx.operation_assignments.findUnique({
        where: {
          document_type_document_id: {
            document_type: type,
            document_id: BigInt(id),
          },
        },
      });
      if (!assignment || assignment.status !== STATUS.PENDING_APPROVAL)
        throw new ConflictException('Không có phân công chờ duyệt');
      if (
        [
          assignment.assigned_to,
          assignment.created_by,
          assignment.updated_by,
          document.created_by,
        ].includes(actor)
      )
        throw new ForbiddenException(
          'Người tạo, người cập nhật phân công hoặc người được giao không được tự duyệt, kể cả khi đổi vai trò',
        );
      if (approve && type === REFERENCE_TYPE.OUTBOUND) {
        if (
          !(await userCanOperate(
            tx,
            assignment.assigned_to,
            assignment.warehouse_id,
            PERMISSION.OUTBOUND.PICK,
          ))
        )
          throw new BadRequestException(
            'Nhân viên không còn quyền lấy hàng tại kho',
          );
        await assertPickingReadyForApproval(tx, BigInt(id));
      }
      return tx.operation_assignments.update({
        where: { id: assignment.id },
        data: {
          status: approve ? STATUS.APPROVED : STATUS.REJECTED,
          approved_by: actor,
          approved_at: new Date(),
          updated_by: actor,
        },
      });
    });
  }
}

export async function invalidateAssignment(
  tx: Tx,
  type: OperationDocumentType,
  id: bigint,
  actor: bigint,
) {
  await tx.operation_assignments.updateMany({
    where: { document_type: type, document_id: id },
    data: {
      status: STATUS.PENDING_APPROVAL,
      approved_by: null,
      approved_at: null,
      updated_by: actor,
    },
  });
}
