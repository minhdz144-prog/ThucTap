'use client';
import { PERMISSION, COUNT_STATUS, ADJUSTMENT_STATUS } from '@/constants';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/fields';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useOperationAssignment } from '../hooks/use-operation-assignment';
import type { DocumentType } from '../types/assignment.types';
export function OperationAssignmentPanel({
  type,
  id,
  warehouseId,
  completed = false,
}: {
  type: DocumentType;
  id: number;
  warehouseId: number;
  completed?: boolean;
}) {
  const f = useOperationAssignment(type, id, warehouseId);
  return <OperationAssignmentContent type={type} state={f} completed={completed} />;
}

export function OperationAssignmentContent({
  type,
  state: f,
  completed = false,
  pickingStarted = false,
}: {
  type: DocumentType;
  state: ReturnType<typeof useOperationAssignment>;
  completed?: boolean;
  pickingStarted?: boolean;
}) {
  if (!f.can(PERMISSION.OPERATION.READ)) return null;
  const { assignment, assignee, selfReview } = f.view;
  return (
    <section className="rounded-lg border bg-white p-3" aria-label="Phân công và duyệt">
      <h3 className="text-sm font-semibold">
        {type === 'OUTBOUND' ? 'Phân công soạn hàng & phê duyệt' : 'Phân công & phê duyệt'}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {assignment
          ? `${assignee?.fullName || assignee?.username || 'Nhân viên đã ngừng hoạt động'} · ${assignment.status === ADJUSTMENT_STATUS.APPROVED ? 'Đã duyệt' : assignment.status === ADJUSTMENT_STATUS.REJECTED ? 'Từ chối' : 'Chờ quản lý ký duyệt'}`
          : type === 'OUTBOUND'
            ? 'Bắt buộc phân công và được quản lý duyệt trước khi lấy hàng. Phân bổ/giữ đủ hàng trước khi duyệt.'
            : 'Chưa phân công. Phiếu dùng quyền vận hành hiện tại.'}
        {f.resource.data?.reviewer &&
          ` · Người duyệt: ${f.resource.data.reviewer.fullName || f.resource.data.reviewer.username}`}
      </p>
      <p className="text-xs text-muted-foreground">{f.view.assignmentHint}</p>
      {f.view.guidance && (
        <p role="status" className="mt-2 rounded-md bg-blue-50 p-3 text-sm text-blue-800">
          {f.view.guidance}
        </p>
      )}
      {type === 'OUTBOUND' &&
        (f.resource.data?.pickingConflicts ?? []).map((conflict) => (
          <p
            key={`${conflict.locationId}:${conflict.orderNo}`}
            role="status"
            className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800"
          >
            Ô {conflict.locationPath} đang dành cho {conflict.employeeName} · đơn {conflict.orderNo}
            . Chờ lấy xong hoặc hủy lệnh trước khi duyệt.
          </p>
        ))}
      <WorkflowFeedback
        loading={f.resource.loading}
        error={f.resource.error || f.action.error}
        onRetry={() => void f.resource.reload()}
      />
      {!completed && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {f.view.canAssign && (!pickingStarted || !assignment) && (
            <>
              <SelectField
                label="Nhân viên thực hiện"
                value={f.selection}
                onValueChange={f.setSelection}
                options={f.view.candidates}
                onOpenChange={f.onCandidatesOpen}
              />
              <Button
                variant="outline"
                disabled={!f.selection || f.action.busy}
                onClick={() => void f.assign()}
              >
                Giao phiếu
              </Button>
            </>
          )}
          {assignment?.status === COUNT_STATUS.PENDING_APPROVAL &&
            f.can(PERMISSION.OPERATION.APPROVE) && (
              <>
                <Button
                  disabled={
                    selfReview ||
                    f.action.busy ||
                    (f.resource.data?.pickingConflicts.length ?? 0) > 0
                  }
                  title={selfReview ? 'Không được tự duyệt khi đổi vai trò' : undefined}
                  onClick={() => void f.requestReview(true)}
                >
                  Duyệt
                </Button>
                <Button
                  variant="outline"
                  disabled={selfReview || f.action.busy}
                  onClick={() => void f.requestReview(false)}
                >
                  Từ chối
                </Button>
              </>
            )}
        </div>
      )}
    </section>
  );
}
