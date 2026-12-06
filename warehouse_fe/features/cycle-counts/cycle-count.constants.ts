import type { CycleCountStatus } from './types/cycle-count.types';
export const COUNT_STATUSES: Record<CycleCountStatus, string> = {
  IN_PROGRESS: 'Đang kiểm kê',
  PENDING_APPROVAL: 'Chờ quản lý ký duyệt',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
};
export const COUNT_ACTION_LABELS = {
  submit: 'Gửi kết quả kiểm kê',
  approve: 'Duyệt điều chỉnh tồn',
  reject: 'Từ chối chênh lệch',
  cancel: 'Hủy đợt kiểm kê',
};
