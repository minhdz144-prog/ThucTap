import { QUERY_MODE, SCAN_MATCH_TYPE } from '../../../../common/constant';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';
import { listWarehouseFilter } from '../../operations/warehouse-scope';

export interface BarcodeLookupResult {
  type:
    | typeof SCAN_MATCH_TYPE.SKU_BARCODE
    | typeof SCAN_MATCH_TYPE.SKU_CODE
    | typeof SCAN_MATCH_TYPE.LOCATION_BIN;
  code: string;
  sku?: {
    id: number;
    skuCode: string;
    name: string;
    description: string | null;
    status: string;
    isLotTracked: boolean;
    isExpiryTracked: boolean;
    isCatchWeight: boolean;
    defaultShelfLifeDays: number | null;
    category: {
      id: number;
      code: string;
      name: string;
    } | null;
  };
  barcodeInfo?: {
    id: number;
    barcode: string;
    barcodeType: string;
    isPrimary: boolean;
    isActive: boolean;
  };
  uomInfo?: {
    uomId: number;
    code: string;
    name: string;
    isBase: boolean;
    factorToBase: number;
  };
  allUoms?: Array<{
    skuUomId: number;
    uomId: number;
    code: string;
    name: string;
    isBase: boolean;
    factorToBase: number;
  }>;
  locationInfo?: {
    id: number;
    warehouseId: number;
    warehouseName: string;
    code: string;
    fullPath: string;
    locationType: string;
    purpose: string;
    isPickable: boolean;
    isActive: boolean;
  };
}

@Injectable()
export class BarcodeLookupService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * BR-C-09: Endpoint tra cứu nhanh mã vạch Barcode SKU hoặc Mã ô kệ BIN cho máy quét di động (Mobile Scanner)
   */
  async lookupCode(
    rawCode: string,
    locationAccess: null | bigint[] = [],
  ): Promise<BarcodeLookupResult> {
    const code = rawCode.trim();

    // 1. Tra cứu theo bảng `sku_barcodes`
    const barcodeRecord = await this.prisma.sku_barcodes.findFirst({
      where: {
        barcode: { equals: code, mode: QUERY_MODE.INSENSITIVE },
        is_active: true,
      },
      include: {
        sku_uom: {
          include: {
            sku: {
              include: { category: true },
            },
            uom: true,
          },
        },
      },
    });

    if (barcodeRecord && barcodeRecord.sku_uom) {
      const skuUom = barcodeRecord.sku_uom;
      const sku = skuUom.sku;

      // Lấy tất cả quy đổi UoM của SKU này
      const allSkuUoms = await this.prisma.sku_uoms.findMany({
        where: { sku_id: sku.id, is_active: true },
        include: { uom: true },
      });

      return {
        type: SCAN_MATCH_TYPE.SKU_BARCODE,
        code,
        sku: {
          id: Number(sku.id),
          skuCode: sku.sku_code,
          name: sku.name,
          description: sku.description,
          status: sku.status,
          isLotTracked: sku.is_lot_tracked,
          isExpiryTracked: sku.is_expiry_tracked,
          isCatchWeight: sku.is_catch_weight,
          defaultShelfLifeDays: sku.default_shelf_life_days,
          category: sku.category
            ? {
                id: Number(sku.category.id),
                code: sku.category.code,
                name: sku.category.name,
              }
            : null,
        },
        barcodeInfo: {
          id: Number(barcodeRecord.id),
          barcode: barcodeRecord.barcode,
          barcodeType: barcodeRecord.barcode_type,
          isPrimary: barcodeRecord.is_primary,
          isActive: barcodeRecord.is_active,
        },
        uomInfo: {
          uomId: Number(skuUom.uom_id),
          code: skuUom.uom.code,
          name: skuUom.uom.name,
          isBase: skuUom.is_base,
          factorToBase: Number(skuUom.factor_to_base ?? 1),
        },
        allUoms: allSkuUoms.map((su) => ({
          skuUomId: Number(su.id),
          uomId: Number(su.uom_id),
          code: su.uom.code,
          name: su.uom.name,
          isBase: su.is_base,
          factorToBase: Number(su.factor_to_base ?? 1),
        })),
      };
    }

    // 2. Tra cứu theo `sku_code` trực tiếp của bảng `skus`
    const skuRecord = await this.prisma.skus.findFirst({
      where: {
        sku_code: { equals: code, mode: QUERY_MODE.INSENSITIVE },
      },
      include: {
        category: true,
        sku_uoms: {
          where: { is_active: true },
          include: { uom: true, sku_barcodes: true },
        },
      },
    });

    if (skuRecord) {
      const baseSkuUom =
        skuRecord.sku_uoms.find((su) => su.is_base) || skuRecord.sku_uoms[0];

      return {
        type: SCAN_MATCH_TYPE.SKU_CODE,
        code,
        sku: {
          id: Number(skuRecord.id),
          skuCode: skuRecord.sku_code,
          name: skuRecord.name,
          description: skuRecord.description,
          status: skuRecord.status,
          isLotTracked: skuRecord.is_lot_tracked,
          isExpiryTracked: skuRecord.is_expiry_tracked,
          isCatchWeight: skuRecord.is_catch_weight,
          defaultShelfLifeDays: skuRecord.default_shelf_life_days,
          category: skuRecord.category
            ? {
                id: Number(skuRecord.category.id),
                code: skuRecord.category.code,
                name: skuRecord.category.name,
              }
            : null,
        },
        uomInfo: baseSkuUom
          ? {
              uomId: Number(baseSkuUom.uom_id),
              code: baseSkuUom.uom.code,
              name: baseSkuUom.uom.name,
              isBase: baseSkuUom.is_base,
              factorToBase: Number(baseSkuUom.factor_to_base ?? 1),
            }
          : undefined,
        allUoms: skuRecord.sku_uoms.map((su) => ({
          skuUomId: Number(su.id),
          uomId: Number(su.uom_id),
          code: su.uom.code,
          name: su.uom.name,
          isBase: su.is_base,
          factorToBase: Number(su.factor_to_base ?? 1),
        })),
      };
    }

    // 3. Tra cứu theo mã Vị trí / Ô kệ (BIN / Location Code)
    if (locationAccess !== null && locationAccess.length === 0)
      throw new ForbiddenException('Cần quyền LOCATION.READ để tra cứu ô kệ');
    const locations = await this.prisma.locations.findMany({
      where: {
        AND: [
          listWarehouseFilter(this.prisma),
          locationAccess === null
            ? {}
            : { warehouse_id: { in: locationAccess } },
        ],
        OR: [
          { code: { equals: code, mode: QUERY_MODE.INSENSITIVE } },
          { full_path: { equals: code, mode: QUERY_MODE.INSENSITIVE } },
        ],
      },
      include: { warehouse: true },
      take: 2,
    });
    if (locations.length > 1)
      throw new BadRequestException(
        'Mã BIN trùng giữa các kho. Chọn kho hoặc quét đường dẫn đầy đủ.',
      );
    const locationRecord = locations[0];

    if (locationRecord) {
      return {
        type: SCAN_MATCH_TYPE.LOCATION_BIN,
        code,
        locationInfo: {
          id: Number(locationRecord.id),
          warehouseId: Number(locationRecord.warehouse_id),
          warehouseName: locationRecord.warehouse.name,
          code: locationRecord.code,
          fullPath: locationRecord.full_path,
          locationType: locationRecord.location_type,
          purpose: locationRecord.purpose,
          isPickable: locationRecord.is_pickable,
          isActive: locationRecord.is_active,
        },
      };
    }

    throw new NotFoundException(
      `Mã vạch hoặc mã vị trí ô kệ '${code}' không tồn tại trên hệ thống`,
    );
  }
}
