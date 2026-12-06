import { ForbiddenException } from '@nestjs/common';
import { OperationAssignmentService } from './operation-assignment.service';
import { OperationsCoreService, Tx } from './operations-core.service';

function setup(actor: bigint) {
  const update = jest.fn().mockResolvedValue({ status: 'APPROVED' });
  const tx = {
    receipts: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ created_by: 1n, status: 'DRAFT' }),
    },
    operation_assignments: {
      findUnique: jest.fn().mockResolvedValue({
        id: 5n,
        status: 'PENDING_APPROVAL',
        assigned_to: 2n,
        created_by: 3n,
        updated_by: 4n,
      }),
      update,
    },
  };
  const core = {
    write: (
      _warehouse: number,
      callback: (tx: Tx, userId: bigint) => Promise<unknown>,
    ) => callback(tx as unknown as Tx, actor),
  };
  return {
    service: new OperationAssignmentService(
      core as unknown as OperationsCoreService,
    ),
    update,
  };
}
describe('Independent assignment approval after reassignment', () => {
  it.each([1n, 2n, 3n, 4n])(
    'blocks creator, assignee and latest assignment editor %s',
    async (actor) => {
      const { service, update } = setup(actor);
      await expect(service.review('INBOUND', 10, 20, true)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.review('INBOUND', 10, 20, false)).rejects.toThrow(
        ForbiddenException,
      );
      expect(update).not.toHaveBeenCalled();
    },
  );
  it('permits an independent approver', async () => {
    const { service, update } = setup(6n);
    await expect(service.review('INBOUND', 10, 20, true)).resolves.toEqual({
      status: 'APPROVED',
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ approved_by: 6n }),
      }),
    );
  });
});

function assignmentSetup(actor: bigint, manager = true) {
  const upsert = jest.fn().mockResolvedValue({ status: 'PENDING_APPROVAL' });
  const documentRead = jest
    .fn()
    .mockResolvedValue({ created_by: 1n, status: 'DRAFT' });
  const taskUpdate = jest.fn();
  const permissionRead = jest
    .fn()
    .mockResolvedValue(manager ? { id: 1n } : null);
  const tx = {
    user_roles: { findFirst: permissionRead },
    receipts: { findFirst: documentRead },
    pick_tasks: { update: taskUpdate },
    operation_assignments: { upsert },
  };
  const core = {
    write: (
      _warehouse: number,
      callback: (tx: Tx, userId: bigint) => Promise<unknown>,
    ) => callback(tx as unknown as Tx, actor),
  };
  return {
    service: new OperationAssignmentService(
      core as unknown as OperationsCoreService,
    ),
    upsert,
    documentRead,
    taskUpdate,
    permissionRead,
  };
}
describe('Manager-only assignment without self-assignment', () => {
  it.each(['INBOUND', 'OUTBOUND', 'PUTAWAY', 'TRANSFER', 'COUNT'] as const)(
    'blocks self-assignment for %s before any document or task change',
    async (type) => {
      const { service, upsert, documentRead, taskUpdate, permissionRead } =
        assignmentSetup(4n);
      await expect(service.assign(type, 10, 20, 4)).rejects.toThrow(
        'Không được tự phân công',
      );
      expect(upsert).not.toHaveBeenCalled();
      expect(taskUpdate).not.toHaveBeenCalled();
      expect(documentRead).not.toHaveBeenCalled();
      expect(permissionRead).not.toHaveBeenCalled();
    },
  );
  it('blocks an assign-only employee from assigning another user', async () => {
    const { service, upsert, documentRead, permissionRead } = assignmentSetup(
      4n,
      false,
    );
    await expect(service.assign('INBOUND', 10, 20, 5)).rejects.toThrow(
      ForbiddenException,
    );
    expect(upsert).not.toHaveBeenCalled();
    expect(documentRead).not.toHaveBeenCalled();
    expect(permissionRead).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          user_id: 4n,
          OR: [{ warehouse_id: 20n }, { warehouse_id: null }],
        }),
      }),
    );
  });
  it('allows a manager to assign another eligible employee and requires independent approval', async () => {
    const { service, upsert } = assignmentSetup(4n);
    await expect(service.assign('INBOUND', 10, 20, 5)).resolves.toEqual({
      status: 'PENDING_APPROVAL',
    });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          assigned_to: 5n,
          created_by: 4n,
          updated_by: 4n,
          status: 'PENDING_APPROVAL',
          approved_by: null,
        }),
      }),
    );
  });
});
