/**
 * Helper mappers to convert Prisma database records (snake_case)
 * into API response DTOs (camelCase) as per MiniWMS technical guidelines.
 */

export function mapCategoryToCamelCase(cat: any) {
  if (!cat) return null;
  return {
    id: Number(cat.id),
    code: cat.code,
    name: cat.name,
    description: cat.description,
    status: cat.status,
    createdAt: cat.created_at,
    createdBy: cat.created_by ? Number(cat.created_by) : null,
    updatedAt: cat.updated_at,
    updatedBy: cat.updated_by ? Number(cat.updated_by) : null,
  };
}

export function mapUomToCamelCase(uom: any) {
  if (!uom) return null;
  return {
    id: Number(uom.id),
    code: uom.code,
    name: uom.name,
    uomType: uom.uom_type,
    decimalScale: uom.decimal_scale,
    isActive: uom.is_active,
    createdAt: uom.created_at,
    createdBy: uom.created_by ? Number(uom.created_by) : null,
    updatedAt: uom.updated_at,
    updatedBy: uom.updated_by ? Number(uom.updated_by) : null,
  };
}

export function mapSkuToCamelCase(sku: any) {
  if (!sku) return null;
  return {
    id: Number(sku.id),
    categoryId: sku.category_id ? Number(sku.category_id) : null,
    skuCode: sku.sku_code,
    imageUrl: sku.image_url ?? null,
    name: sku.name,
    description: sku.description,
    status: sku.status,
    isLotTracked: sku.is_lot_tracked,
    isExpiryTracked: sku.is_expiry_tracked,
    isCatchWeight: sku.is_catch_weight,
    defaultShelfLifeDays: sku.default_shelf_life_days,
    weightPerBaseUnit:
      sku.weight_per_base_unit == null
        ? null
        : Number(sku.weight_per_base_unit),
    volumePerBaseUnit:
      sku.volume_per_base_unit == null
        ? null
        : Number(sku.volume_per_base_unit),
    category: sku.category ? mapCategoryToCamelCase(sku.category) : null,
    units: sku.sku_uoms?.map(
      (unit: {
        id: bigint;
        uom_id: bigint;
        is_base: boolean;
        conversion_type: string;
        factor_to_base: { toNumber(): number } | null;
        is_active: boolean;
        uom?: { code: string; name: string; is_active: boolean };
      }) => ({
        id: Number(unit.id),
        uomId: Number(unit.uom_id),
        code: unit.uom?.code ?? '',
        name: unit.uom?.name ?? '',
        isBase: unit.is_base,
        conversionType: unit.conversion_type,
        factorToBase: unit.factor_to_base?.toNumber() ?? null,
        isActive: unit.is_active && unit.uom?.is_active !== false,
      }),
    ),
    barcodes: sku.sku_uoms
      ? sku.sku_uoms.flatMap((su: any) =>
          (su.sku_barcodes || []).map(mapBarcodeToCamelCase),
        )
      : undefined,
    createdAt: sku.created_at,
    createdBy: sku.created_by ? Number(sku.created_by) : null,
    updatedAt: sku.updated_at,
    updatedBy: sku.updated_by ? Number(sku.updated_by) : null,
  };
}

export function mapBarcodeToCamelCase(barcode: any) {
  if (!barcode) return null;
  return {
    id: Number(barcode.id),
    skuUomId: Number(barcode.sku_uom_id),
    supplierId: barcode.supplier_id ? Number(barcode.supplier_id) : null,
    barcode: barcode.barcode,
    barcodeType: barcode.barcode_type,
    isPrimary: barcode.is_primary,
    isActive: barcode.is_active,
    createdAt: barcode.created_at,
    createdBy: barcode.created_by ? Number(barcode.created_by) : null,
    updatedAt: barcode.updated_at,
    updatedBy: barcode.updated_by ? Number(barcode.updated_by) : null,
  };
}

export function mapWarehouseToCamelCase(wh: any) {
  if (!wh) return null;
  return {
    id: Number(wh.id),
    code: wh.code,
    name: wh.name,
    address: wh.address,
    status: wh.status,
    createdAt: wh.created_at,
    createdBy: wh.created_by ? Number(wh.created_by) : null,
    updatedAt: wh.updated_at,
    updatedBy: wh.updated_by ? Number(wh.updated_by) : null,
  };
}

export function mapLocationToCamelCase(loc: any) {
  if (!loc) return null;
  return {
    id: Number(loc.id),
    warehouseId: Number(loc.warehouse_id),
    parentId: loc.parent_id ? Number(loc.parent_id) : null,
    locationType: loc.location_type,
    code: loc.code,
    fullPath: loc.full_path,
    purpose: loc.purpose,
    maxWeight: loc.max_weight == null ? null : Number(loc.max_weight),
    maxVolume: loc.max_volume == null ? null : Number(loc.max_volume),
    isPickable: loc.is_pickable,
    canPutaway: loc.can_putaway,
    canStore: loc.can_store,
    isActive: loc.is_active,
    warehouse: loc.warehouse
      ? mapWarehouseToCamelCase(loc.warehouse)
      : undefined,
    children: loc.children
      ? loc.children.map(mapLocationToCamelCase)
      : undefined,
    createdAt: loc.created_at,
    createdBy: loc.created_by ? Number(loc.created_by) : null,
    updatedAt: loc.updated_at,
    updatedBy: loc.updated_by ? Number(loc.updated_by) : null,
  };
}

export function mapSupplierToCamelCase(sup: any) {
  if (!sup) return null;
  return {
    id: Number(sup.id),
    code: sup.code,
    name: sup.name,
    taxCode: sup.tax_code,
    contactName: sup.contact_name,
    contactEmail: sup.contact_email,
    contactPhone: sup.contact_phone,
    address: sup.address,
    status: sup.status,
    createdAt: sup.created_at,
    createdBy: sup.created_by ? Number(sup.created_by) : null,
    updatedAt: sup.updated_at,
    updatedBy: sup.updated_by ? Number(sup.updated_by) : null,
  };
}

export function mapSkuSupplierToCamelCase(item: any) {
  if (!item) return null;
  return {
    id: Number(item.id),
    skuId: Number(item.sku_id),
    supplierId: Number(item.supplier_id),
    supplierSkuCode: item.supplier_sku_code,
    purchasePrice: item.purchase_price ? Number(item.purchase_price) : 0,
    isPreferred: item.is_preferred,
    status: item.status,
    sku: item.sku ? mapSkuToCamelCase(item.sku) : undefined,
    supplier: item.supplier ? mapSupplierToCamelCase(item.supplier) : undefined,
    createdAt: item.created_at,
    createdBy: item.created_by ? Number(item.created_by) : null,
    updatedAt: item.updated_at,
    updatedBy: item.updated_by ? Number(item.updated_by) : null,
  };
}
