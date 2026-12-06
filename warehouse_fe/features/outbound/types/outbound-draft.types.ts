export type OutboundDraftLine = {
  key: number;
  skuId: string;
  quantity: string;
  unitPrice: string;
  minimumShelfLifeDays?: string;
  uomId?: number;
  uomLabel?: string;
};

export const createEmptyOutboundLine = (key: number): OutboundDraftLine => ({
  key,
  skuId: '',
  quantity: '',
  unitPrice: '0',
});

export interface OutboundDraftForm {
  orderNo: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  deliveryDate: string;
  pickingDueAt: string;
  minimumShelfLifeDays: string;
  note: string;
}
