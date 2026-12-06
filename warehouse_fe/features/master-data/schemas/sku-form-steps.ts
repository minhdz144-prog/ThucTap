import { stepValidation } from '@/lib/form-steps';
import { skuSchema, type SkuForm } from './master-data';
export function skuFormSteps(form: SkuForm, editing: boolean, unitError?: string) {
  const validation = skuSchema.safeParse(form);

  return [
    {
      title: 'Thông tin sản phẩm',
      ...stepValidation(
        validation,
        ['skuCode', 'name', 'imageUrl', 'categoryId', 'uomId', 'status', 'shelfLife'],
        !editing && !form.uomId ? 'Chọn đơn vị tính cơ sở.' : undefined
      ),
    },
    {
      title: 'Bảo quản & đơn vị',
      ...stepValidation(
        validation,
        ['weightPerBaseUnit', 'volumePerBaseUnit', 'isLotTracked', 'isExpiryTracked', 'units'],
        unitError || undefined
      ),
    },
    { title: 'Kiểm tra & lưu', valid: true },
  ];
}
