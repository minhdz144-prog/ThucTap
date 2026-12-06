export interface SkuLabel {
  skuId: string;
  uomId: string;
  skuCode: string;
  skuName: string;
  uomCode: string;
  uomName: string;
  baseUomCode: string;
  factorToBase: string | null;
  barcode: string | null;
  qrDataUrl: string | null;
}
