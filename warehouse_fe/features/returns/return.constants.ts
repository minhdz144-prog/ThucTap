import { LOCATION_PURPOSE } from '@/constants';
import type { ReturnDisposition } from './types/return.types';
export const RETURN_DISPOSITIONS: Record<ReturnDisposition, string> = {
  RESTOCK: 'Bán lại',
  DAMAGED: 'Hàng lỗi',
  QC_PENDING: 'Chờ kiểm tra chất lượng (QC)',
};
export const RETURN_DISPOSITION_DESCRIPTIONS: Record<ReturnDisposition, string> = {
  RESTOCK: 'Hàng đạt chất lượng, còn hạn dùng; nhận vào ô lưu trữ để bán lại.',
  DAMAGED: 'Hàng lỗi hoặc hỏng; nhận vào ô hàng lỗi, không phân bổ để xuất.',
  QC_PENDING:
    'Chưa xác định chất lượng; nhận vào ô kiểm định và chưa phân bổ để xuất. Sau QC, chuyển sang bán lại hoặc hàng lỗi.',
};
export const RETURN_DESTINATION_LABELS: Record<ReturnDisposition, string> = {
  RESTOCK: 'Lưu trữ',
  DAMAGED: 'Hàng lỗi',
  QC_PENDING: 'Kiểm định (QC)',
};
export const RETURN_STATUS_LABELS = {
  RECEIVED: 'Đã tiếp nhận',
  QC_PENDING: 'Chờ QC',
  REVERSED: 'Đã đảo phiếu',
};
export const RETURN_PURPOSES = {
  RESTOCK: LOCATION_PURPOSE.STORAGE,
  DAMAGED: LOCATION_PURPOSE.DAMAGED,
  QC_PENDING: LOCATION_PURPOSE.QC,
} as const;
