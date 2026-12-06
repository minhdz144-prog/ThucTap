import { stepValidation } from '@/lib/form-steps';
import { outboundDraftSchema } from './outbound.schema';
import { fixedSkuUnits, baseSkuUnit } from '@/features/master-data/utils/sku-units';
import type { Sku } from '@/features/master-data/types/master-data.types';
import type { OutboundDraftForm, OutboundDraftLine } from '../types/outbound-draft.types';
export function outboundCreateSteps(
  form: OutboundDraftForm,
  lines: OutboundDraftLine[],
  skus: Sku[],
  ready: boolean
) {
  const validation = outboundDraftSchema.safeParse({ ...form, items: lines });
  const invalidCatalog = lines.some((line) => {
    const sku = skus.find((sku) => String(sku.id) === line.skuId);
    return (
      !sku ||
      !(line.uomId ? fixedSkuUnits(sku).some((u) => u.uomId === line.uomId) : baseSkuUnit(sku))
    );
  });
  const needsDate = lines.some(
    (line) => skus.find((sku) => String(sku.id) === line.skuId)?.isExpiryTracked
  );

  return [
    {
      title: 'Kho & khách hàng',
      ...stepValidation(
        validation,
        ['orderNo', 'customerName', 'customerPhone', 'shippingAddress'],
        !ready ? 'Đang chờ danh mục mặt hàng hợp lệ. Hãy tải lại nếu có lỗi.' : undefined
      ),
    },
    {
      title: 'Mặt hàng',
      ...stepValidation(
        validation,
        ['items'],
        invalidCatalog ? 'Chọn mặt hàng và đơn vị tính đang sử dụng.' : undefined
      ),
    },
    {
      title: 'Lịch giao & kiểm tra',
      ...stepValidation(
        validation,
        ['deliveryDate', 'pickingDueAt', 'minimumShelfLifeDays', 'note'],
        needsDate && !form.deliveryDate
          ? 'Nhập ngày giao dự kiến cho hàng có hạn sử dụng.'
          : undefined
      ),
    },
  ];
}
