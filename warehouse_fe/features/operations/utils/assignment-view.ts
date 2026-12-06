import { PERMISSION, COUNT_STATUS, type PermissionCode } from '@/constants';
import type { AssignmentDetails, DocumentType } from '../types/assignment.types';

export function assignmentView(
  type: DocumentType,
  data: AssignmentDetails | undefined,
  userId: string,
  can: (permission: PermissionCode) => boolean
) {
  const canAssign = can(PERMISSION.OPERATION.ASSIGN) && can(PERMISSION.OPERATION.APPROVE);
  const assignment = data?.assignment;
  const selfReview = [
    data?.documentCreatedBy,
    assignment?.assignedTo,
    assignment?.createdBy,
    assignment?.updatedBy,
  ].some((id) => id != null && String(id) === userId);
  const assignee = data?.candidates.find(
    (candidate) => String(candidate.id) === String(assignment?.assignedTo)
  );
  return {
    assignment,
    canAssign,
    assignee,
    selfReview,
    candidates: (data?.candidates ?? [])
      .filter((candidate) => canAssign && String(candidate.id) !== userId)
      .map((candidate) => ({
        value: String(candidate.id),
        label: candidate.fullName || candidate.username || 'Nhân viên',
      })),
    assignmentHint: canAssign
      ? 'Giao cho nhân viên khác và nhờ người có quyền duyệt độc lập. Người tạo chứng từ/phân công không được tự duyệt.'
      : 'Chỉ quản lý được giao phiếu cho người khác. Bạn không được tự nhận hoặc tự phân công.',
    guidance:
      assignment?.status === COUNT_STATUS.PENDING_APPROVAL
        ? selfReview
          ? 'Cần một người khác có quyền duyệt tại kho này. Người tạo chứng từ, người tạo/cập nhật phân công và người được giao không được tự duyệt, kể cả khi đổi vai trò.'
          : 'Đang chờ người có quyền duyệt tại kho này phê duyệt độc lập trước khi thực hiện.'
        : undefined,
    reviewDescription:
      type === 'COUNT'
        ? 'Phân công người thực đếm; chênh lệch được duyệt riêng. Người tạo/người được giao không được tự duyệt.'
        : type === 'OUTBOUND'
          ? 'Cần giữ đủ hàng; mỗi ô nguồn chỉ dành cho một lệnh chưa hoàn tất. Người tạo/người được giao không được tự duyệt.'
          : 'Người thực hiện chỉ xử lý phiếu sau khi duyệt phân công độc lập.',
  };
}
