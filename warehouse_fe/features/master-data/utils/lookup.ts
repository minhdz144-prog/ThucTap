import type { Sku } from '../types/master-data.types';

// The catalog contains SKU/barcodes only; location scanning stays in its own module.
export function findMasterDataSkus(skus: Sku[], query: string): Sku[] {
  const value = query.trim().toLocaleLowerCase('vi');
  if (!value) return [];
  const barcodeMatches = skus.filter((sku) =>
    sku.barcodes?.some(
      (barcode) => barcode.isActive !== false && barcode.barcode.toLocaleLowerCase('vi') === value
    )
  );
  if (barcodeMatches.length) return barcodeMatches;
  const codeMatches = skus.filter((sku) => sku.skuCode.toLocaleLowerCase('vi') === value);
  if (codeMatches.length) return codeMatches;
  return skus.filter((sku) => sku.name.toLocaleLowerCase('vi').includes(value));
}
