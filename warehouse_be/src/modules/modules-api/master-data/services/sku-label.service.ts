import { Injectable, NotFoundException } from '@nestjs/common';
import * as QRCode from 'qrcode';
import { identifier } from '../../../../common/validation/numeric-contract';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';

@Injectable()
export class SkuLabelService {
  constructor(private readonly prisma: PrismaService) {}

  async get(skuId: string, uomId: string) {
    const unit = await this.prisma.sku_uoms.findFirst({
      where: {
        sku_id: BigInt(identifier(skuId)),
        uom_id: BigInt(identifier(uomId)),
        is_active: true,
        uom: { is_active: true },
      },
      include: {
        sku: {
          include: {
            sku_uoms: {
              where: {
                is_base: true,
                is_active: true,
                uom: { is_active: true },
              },
              include: { uom: true },
            },
          },
        },
        uom: true,
        sku_barcodes: {
          where: { is_active: true },
          orderBy: [{ is_primary: 'desc' }, { id: 'asc' }],
          take: 1,
        },
      },
    });
    if (!unit)
      throw new NotFoundException(
        'Đơn vị SKU không tồn tại hoặc đã vô hiệu hóa',
      );
    const base = unit.sku.sku_uoms[0];
    if (!base) throw new NotFoundException('SKU chưa có đơn vị cơ sở');
    const barcode = unit.sku_barcodes[0]?.barcode ?? null;
    return {
      skuId: unit.sku_id.toString(),
      uomId: unit.uom_id.toString(),
      skuCode: unit.sku.sku_code,
      skuName: unit.sku.name,
      uomCode: unit.uom.code,
      uomName: unit.uom.name,
      baseUomCode: base.uom.code,
      factorToBase: unit.factor_to_base?.toString() ?? null,
      barcode,
      qrDataUrl: barcode
        ? await QRCode.toDataURL(barcode, {
            width: 300,
            margin: 4,
            errorCorrectionLevel: 'M',
          })
        : null,
    };
  }
}
