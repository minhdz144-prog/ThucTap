import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ROLE_CODE, STATUS } from '../../../common/constant';
import { Prisma } from '@prisma/client';
import { exactDecimal } from '../../../common/validation/numeric-contract';
import { baseUnitPrice } from './outbound-quantities';
import type { HandleShortageDto } from './dto/handle-shortage.dto';
import type { OrderLine } from './outbound-order';
import type { Tx } from '../operations/operations-core.service';

export function substitutionTerms(
  dto: HandleShortageDto,
  original: OrderLine,
  missing: Prisma.Decimal,
  now = new Date(),
) {
  const confirmation = dto.customerConfirmation?.trim(),
    reason = dto.substitutionReason?.trim();
  if (
    !confirmation ||
    !reason ||
    !dto.customerConfirmedAt ||
    !/T.*(Z|[+-]\d{2}:\d{2})$/.test(dto.customerConfirmedAt)
  )
    throw new BadRequestException(
      'Cần lý do thay thế và xác nhận khách hàng kèm thời điểm có múi giờ.',
    );
  const confirmedAt = new Date(dto.customerConfirmedAt);
  if (!Number.isFinite(confirmedAt.getTime()) || confirmedAt > now)
    throw new BadRequestException(
      'Thời điểm xác nhận khách hàng không hợp lệ hoặc ở tương lai.',
    );
  const factor = exactDecimal(dto.equivalentFactor ?? '1', 6);
  if (factor.lte(0))
    throw new BadRequestException('Hệ số tương đương phải dương.');
  const Exact = Prisma.Decimal.clone({ precision: 40 });
  const quantity = new Exact(missing.toString()).div(factor.toString());
  if (
    quantity.decimalPlaces() > 4 ||
    !quantity.mul(factor.toString()).eq(missing.toString())
  )
    throw new BadRequestException(
      'Lượng hàng thay thế phải biểu diễn chính xác tới 4 số thập phân; chỉnh hệ số hoặc lượng yêu cầu.',
    );
  const replacementQuantity = exactDecimal(quantity.toString(), 4);
  const price = new Exact(baseUnitPrice(original).toString())
    .mul(factor.toString())
    .toDecimalPlaces(4, Exact.ROUND_HALF_UP);
  return {
    factor,
    replacementQuantity,
    replacementUnitPrice: exactDecimal(price.toString(), 4),
    confirmation,
    reason,
    confirmedAt,
  };
}

export async function assertSubstitutionManager(
  tx: Tx,
  actor: bigint,
  warehouseId: bigint,
) {
  const manager = await tx.user_roles.findFirst({
    where: {
      user_id: actor,
      is_active: true,
      user: { status: STATUS.ACTIVE, is_deleted: false },
      role: { is_active: true },
      AND: [
        { OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }] },
        {
          OR: [
            {
              role: { code: ROLE_CODE.WH_MANAGER },
              OR: [{ warehouse_id: warehouseId }, { warehouse_id: null }],
            },
            { role: { code: ROLE_CODE.ADMIN }, warehouse_id: null },
          ],
        },
      ],
    },
  });
  if (!manager)
    throw new ForbiddenException(
      'Chỉ quản lý kho hoặc quản trị toàn hệ thống được xác nhận thay thế.',
    );
}

export async function recordSubstitution(
  tx: Tx,
  actor: bigint,
  orderId: bigint,
  originalLineId: bigint,
  replacementLineId: bigint,
  missing: Prisma.Decimal,
  terms: ReturnType<typeof substitutionTerms>,
) {
  const agreement = await tx.outbound_substitution_agreements.create({
    data: {
      order_id: orderId,
      original_line_id: originalLineId,
      replacement_line_id: replacementLineId,
      equivalent_factor: terms.factor,
      original_base_quantity: missing,
      replacement_base_quantity: terms.replacementQuantity,
      replacement_unit_price: terms.replacementUnitPrice,
      price_policy: 'ORIGINAL_EQUIVALENT',
      customer_confirmation: terms.confirmation,
      substitution_reason: terms.reason,
      customer_confirmed_at: terms.confirmedAt,
      created_by: actor,
      updated_by: actor,
    },
  });
  return {
    id: agreement.id.toString(),
    equivalentFactor: terms.factor.toString(),
    originalBaseQuantity: missing.toString(),
    replacementBaseQuantity: terms.replacementQuantity.toString(),
    replacementUnitPrice: terms.replacementUnitPrice.toString(),
    customerConfirmation: terms.confirmation,
    substitutionReason: terms.reason,
    customerConfirmedAt: terms.confirmedAt.toISOString(),
    confirmedBy: actor.toString(),
    pricePolicy: 'ORIGINAL_EQUIVALENT',
  };
}
