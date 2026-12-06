import {
  DECIMAL_LIMIT,
  LOCATION_TYPE,
  OPENING_STOCK_IMPORT,
  STATUS,
  VALIDATION_PATTERN,
} from '../../../common/constant';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { OpeningStockItemDto } from './dto/opening-stock.dto';

export interface OpeningStockPreviewRow {
  rowNumber: number;
  skuCode: string;
  locationCode: string;
  lotNo: string;
  manufacturedAt: string;
  expiryDate: string;
  quantity: number;
  errors: string[];
  item?: OpeningStockItemDto;
}

function excelDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime()))
    return value.toISOString().slice(0, 10);
  if (typeof value === 'number') {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed)
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
  }
  return String(value ?? '').trim();
}

@Injectable()
export class OpeningStockPreviewService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(file: Express.Multer.File, warehouseId: number) {
    if (
      !file?.buffer ||
      !VALIDATION_PATTERN.EXCEL_EXTENSION.test(file.originalname)
    )
      throw new BadRequestException('Chỉ chấp nhận file .xlsx');
    if (file.size > OPENING_STOCK_IMPORT.MAX_FILE_BYTES)
      throw new BadRequestException('File Excel không được vượt quá 5 MB');
    const warehouse = await this.prisma.warehouses.findUnique({
      where: { id: BigInt(warehouseId) },
      select: { status: true },
    });
    if (warehouse?.status !== STATUS.ACTIVE)
      throw new NotFoundException('Kho không tồn tại hoặc đã vô hiệu hóa');

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(file.buffer, { type: 'buffer', cellDates: false });
    } catch {
      throw new BadRequestException('Không đọc được file Excel');
    }
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new BadRequestException('File Excel không có dữ liệu');
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: true,
    });
    const requiredColumns = OPENING_STOCK_IMPORT.REQUIRED_COLUMNS;
    const headers = new Set(
      XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, range: 0 })[0] ??
        [],
    );
    if (requiredColumns.some((column) => !headers.has(column)))
      throw new BadRequestException('Excel cần có cột skuCode và quantity');
    if (!rows.length || rows.length > OPENING_STOCK_IMPORT.MAX_ROWS)
      throw new BadRequestException('Excel cần có từ 1 đến 5000 dòng dữ liệu');

    const skuCodes = [
      ...new Set(
        rows.map((row) => String(row.skuCode ?? '').trim()).filter(Boolean),
      ),
    ];
    const locationCodes = [
      ...new Set(
        rows
          .map((row) => String(row.locationCode ?? '').trim())
          .filter(Boolean),
      ),
    ];
    const [skus, locations] = await Promise.all([
      this.prisma.skus.findMany({
        where: { sku_code: { in: skuCodes } },
        select: {
          id: true,
          sku_code: true,
          status: true,
          is_lot_tracked: true,
          is_expiry_tracked: true,
        },
      }),
      this.prisma.locations.findMany({
        where: {
          warehouse_id: BigInt(warehouseId),
          code: { in: locationCodes },
        },
        select: { id: true, code: true, location_type: true, is_active: true },
      }),
    ]);
    const skuByCode = new Map(skus.map((sku) => [sku.sku_code, sku]));
    const locationByCode = new Map(
      locations.map((location) => [location.code, location]),
    );

    const previewRows: OpeningStockPreviewRow[] = rows.map((row, index) => {
      const skuCode = String(row.skuCode ?? '').trim();
      const locationCode = String(row.locationCode ?? '').trim();
      const lotNo = String(row.lotNo ?? '').trim();
      const manufacturedAt = excelDate(row.manufacturedAt);
      const expiryDate = excelDate(row.expiryDate);
      const quantity = Number(row.quantity);
      const sku = skuByCode.get(skuCode);
      const location = locationCode
        ? locationByCode.get(locationCode)
        : undefined;
      const errors: string[] = [];
      if (!sku || sku.status !== STATUS.ACTIVE)
        errors.push('SKU không tồn tại hoặc đã vô hiệu hóa');
      if (
        locationCode &&
        (!location ||
          !location.is_active ||
          location.location_type !== LOCATION_TYPE.BIN)
      )
        errors.push('Vị trí không phải BIN hoạt động trong kho');
      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        Math.round(quantity * DECIMAL_LIMIT.SCALE_FACTOR) !==
          quantity * DECIMAL_LIMIT.SCALE_FACTOR
      )
        errors.push('Số lượng phải dương và có tối đa 4 chữ số thập phân');
      if (sku?.is_lot_tracked && !lotNo) errors.push('SKU yêu cầu mã lô');
      if (sku?.is_expiry_tracked && !expiryDate)
        errors.push('SKU yêu cầu hạn sử dụng');
      if (manufacturedAt && !VALIDATION_PATTERN.DATE_ONLY.test(manufacturedAt))
        errors.push('Ngày sản xuất phải là YYYY-MM-DD');
      if (expiryDate && !VALIDATION_PATTERN.DATE_ONLY.test(expiryDate))
        errors.push('Hạn sử dụng phải là YYYY-MM-DD');
      if (
        manufacturedAt &&
        expiryDate &&
        VALIDATION_PATTERN.DATE_ONLY.test(manufacturedAt) &&
        VALIDATION_PATTERN.DATE_ONLY.test(expiryDate) &&
        expiryDate < manufacturedAt
      )
        errors.push('Hạn sử dụng trước ngày sản xuất');
      return {
        rowNumber: index + 2,
        skuCode,
        locationCode,
        lotNo,
        manufacturedAt,
        expiryDate,
        quantity,
        errors,
        ...(errors.length === 0 && sku
          ? {
              item: {
                skuId: Number(sku.id),
                ...(location ? { locationId: Number(location.id) } : {}),
                ...(lotNo ? { lotNo } : {}),
                ...(manufacturedAt ? { manufacturedAt } : {}),
                ...(expiryDate ? { expiryDate } : {}),
                quantity,
              },
            }
          : {}),
      };
    });
    return {
      warehouseId,
      totalRows: previewRows.length,
      errorRows: previewRows.filter((row) => row.errors.length).length,
      canImport: previewRows.every((row) => row.errors.length === 0),
      rows: previewRows,
    };
  }
}
