import { STATUS } from '../../../common/constant';
import { ConflictException } from '@nestjs/common';

export function assertExistingLotMetadata(
  lot: {
    lot_no: string;
    status?: string;
    manufactured_at: Date | null;
    expiry_date: Date | null;
  },
  input: { manufacturedAt?: string; expiryDate?: string },
): void {
  if (lot.status && lot.status !== STATUS.ACTIVE)
    throw new ConflictException(
      `Lô ${lot.lot_no} đã ngừng lưu thông; không thể nhận thêm hàng`,
    );
  const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
  for (const [value, stored, label] of [
    [input.manufacturedAt, lot.manufactured_at, 'Ngày sản xuất'],
    [input.expiryDate, lot.expiry_date, 'Hạn sử dụng'],
  ] as const) {
    if (value !== undefined && day(new Date(value)) !== day(stored))
      throw new ConflictException(
        `${label} của lô ${lot.lot_no} không khớp dữ liệu đã lưu; kiểm tra lại mã lô`,
      );
  }
}
