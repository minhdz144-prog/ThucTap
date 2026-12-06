import { stepValidation } from '@/lib/form-steps';
export function inboundCreateSteps(
  draftValidation: Parameters<typeof stepValidation>[0],
  canSubmit: boolean
) {
  return [
    {
      title: 'Kho & nhà cung cấp',
      ...stepValidation(draftValidation, ['warehouseId', 'supplierId', 'receiptNo', 'note']),
    },
    {
      title: 'Mặt hàng',
      ...stepValidation(
        draftValidation,
        ['items'],
        !canSubmit
          ? 'Chọn mặt hàng, đơn vị, số lượng và điền thông tin lô / hạn dùng bắt buộc.'
          : undefined
      ),
    },
    { title: 'Kiểm tra & lưu', valid: true },
  ];
}
