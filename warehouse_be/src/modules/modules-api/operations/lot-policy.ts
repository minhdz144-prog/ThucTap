import { BadRequestException, ConflictException } from '@nestjs/common';
import { STATUS } from '../../../common/constant';
import { addCalendarDays, businessToday, expiryDays } from './expiry-date';

export interface LotStock {
  sku: { status: string; is_expiry_tracked: boolean };
  lot: { status: string; expiry_date: Date | null; lot_no?: string } | null;
}

export function minimumShelfLifeDays(): number {
  const days = Number(process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS?.trim() || 2);
  if (!Number.isInteger(days) || days < 0 || days > 365)
    throw new Error(
      'OUTBOUND_MIN_SHELF_LIFE_DAYS must be an integer from 0 to 365',
    );
  return days;
}

/** General circulation policy; quarantine/disposal may still move rejected stock. */
export function lotCanCirculate(stock: LotStock, now = new Date()): boolean {
  return (
    stock.sku.status === STATUS.ACTIVE &&
    (!stock.lot || stock.lot.status === STATUS.ACTIVE) &&
    (!stock.sku.is_expiry_tracked || !!stock.lot?.expiry_date) &&
    (!stock.lot?.expiry_date || expiryDays(stock.lot.expiry_date, now)! >= 0)
  );
}

export function minimumOutboundExpiry(
  deliveryDate: Date | null | undefined,
  now = new Date(),
  days = minimumShelfLifeDays(),
): Date | null {
  if (!deliveryDate) return null;
  if (!Number.isFinite(deliveryDate.getTime()))
    throw new BadRequestException('Ngày giao hàng không hợp lệ');
  const deliveryDay = businessToday(deliveryDate);
  if (deliveryDay < businessToday(now))
    throw new ConflictException({
      code: 'DELIVERY_DATE_PASSED',
      message: 'Ngày giao hàng đã qua; cần cập nhật lịch giao và phân bổ lại',
    });
  if (!Number.isInteger(days) || days < 0 || days > 365)
    throw new BadRequestException(
      'HSD tối thiểu phải từ 0 đến 365 ngày sau ngày giao',
    );
  return addCalendarDays(deliveryDay, days);
}

export function requireDeliveryDate(
  expiryTracked: boolean,
  minimumExpiry: Date | null,
): void {
  if (expiryTracked && !minimumExpiry)
    throw new BadRequestException({
      code: 'DELIVERY_DATE_REQUIRED',
      message: 'Cần ngày giao hàng để phân bổ lô có hạn sử dụng',
    });
}

export function outboundLotEligible(
  stock: LotStock,
  minimumExpiry: Date | null,
): boolean {
  return (
    lotCanCirculate(stock) &&
    (!(stock.sku.is_expiry_tracked || stock.lot?.expiry_date) ||
      (!!minimumExpiry &&
        !!stock.lot?.expiry_date &&
        stock.lot.expiry_date >= minimumExpiry))
  );
}

export function assertOutboundLot(
  stock: LotStock,
  minimumExpiry: Date | null,
): void {
  requireDeliveryDate(
    stock.sku.is_expiry_tracked || !!stock.lot?.expiry_date,
    minimumExpiry,
  );
  if (!outboundLotEligible(stock, minimumExpiry))
    throw new ConflictException({
      code: 'LOT_NOT_ELIGIBLE',
      message: `Lô ${stock.lot?.lot_no ?? ''} không còn đủ điều kiện xuất; cần thay lô hoặc phân bổ lại`,
      lotNo: stock.lot?.lot_no ?? null,
      minimumExpiryDate: minimumExpiry?.toISOString().slice(0, 10) ?? null,
    });
}

/** Shared locks keep expiry/status changes from racing a circulation write. */
export async function lockLot(
  tx: import('@prisma/client').Prisma.TransactionClient,
  lotId: bigint | null,
): Promise<void> {
  if (lotId !== null)
    await tx.$queryRaw`SELECT id FROM lots WHERE id = ${lotId} FOR SHARE`;
}
