import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DECIMAL_LIMIT } from '../../../../common/constant';
import {
  exactDecimal,
  identifier,
} from '../../../../common/validation/numeric-contract';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';
import { ConvertUomDto, ConvertUomExactDto } from '../dto/uom-conversion.dto';

export interface UomConversionResult {
  skuId: number;
  skuCode: string;
  fromUomId: number;
  fromUomCode: string;
  toUomId: number;
  toUomCode: string;
  originalQuantity: number;
  factor: number;
  convertedQuantity: number;
  isBaseUom: boolean;
}

@Injectable()
export class UomConversionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Quy đổi số lượng từ đơn vị tính nguồn (fromUomId) về Đơn vị tính cơ sở (Base UoM) của SKU.
   * Dùng chung cho các nghiệp vụ Nhập kho, Cất hàng và Đặt hàng.
   */
  async convertToBaseQuantity(
    skuId: number | bigint,
    fromUomId: number | bigint,
    quantity: number | string,
    tx?: Prisma.TransactionClient,
  ): Promise<{
    skuId: number;
    fromUomId: number;
    baseUomId: number;
    originalQuantity: number | string;
    factorToBase: number;
    baseQuantity: number;
    baseQuantityExact: string;
  }> {
    const skuBigInt = BigInt(skuId);
    const fromUomBigInt = BigInt(fromUomId);
    const client = tx ?? this.prisma;

    // 1. Kiểm tra SKU có tồn tại không
    const sku = await client.skus.findUnique({
      where: { id: skuBigInt },
    });
    if (!sku) {
      throw new NotFoundException(`SKU #${skuId} không tồn tại trên hệ thống`);
    }

    // 2. Tìm cấu hình quy đổi của fromUomId đối với SKU này
    const fromSkuUom = await client.sku_uoms.findFirst({
      where: {
        sku_id: skuBigInt,
        uom_id: fromUomBigInt,
        is_active: true,
        uom: { is_active: true },
      },
      include: { uom: true },
    });

    if (!fromSkuUom) {
      throw new BadRequestException(
        `Đơn vị tính #${fromUomId} chưa được cấu hình quy đổi cho SKU #${skuId} hoặc đã bị vô hiệu hóa`,
      );
    }

    // 3. Tìm Base UoM của SKU
    const baseSkuUom = await client.sku_uoms.findFirst({
      where: {
        sku_id: skuBigInt,
        is_base: true,
        is_active: true,
        uom: { is_active: true },
      },
      include: { uom: true },
    });

    if (!baseSkuUom) {
      throw new BadRequestException(
        `SKU #${skuId} chưa được cấu hình Đơn vị tính cơ sở (Base UoM)`,
      );
    }

    const factorDecimal = this.fixedFactor(fromSkuUom);
    const factor = factorDecimal.toNumber();
    const Exact = Prisma.Decimal.clone({ precision: 40 });
    const baseQuantityExact = exactDecimal(
      new Exact(exactDecimal(quantity, DECIMAL_LIMIT.SCALE).toString())
        .mul(factorDecimal.toString())
        .toDecimalPlaces(DECIMAL_LIMIT.SCALE, Exact.ROUND_HALF_UP)
        .toString(),
      DECIMAL_LIMIT.SCALE,
    ).toString();
    const baseQuantity = Number(baseQuantityExact);

    return {
      skuId: Number(skuId),
      fromUomId: Number(fromUomId),
      baseUomId: Number(baseSkuUom.uom_id),
      originalQuantity: quantity,
      factorToBase: factor,
      baseQuantity,
      baseQuantityExact,
    };
  }

  /**
   * Quy đổi từ Base UoM sang đơn vị tính đích (toUomId)
   */
  async convertFromBaseQuantity(
    skuId: number | bigint,
    toUomId: number | bigint,
    baseQuantity: number,
  ): Promise<{
    skuId: number;
    toUomId: number;
    baseQuantity: number;
    factorToBase: number;
    convertedQuantity: number;
  }> {
    const skuBigInt = BigInt(skuId);
    const toUomBigInt = BigInt(toUomId);

    const toSkuUom = await this.prisma.sku_uoms.findFirst({
      where: {
        sku_id: skuBigInt,
        uom_id: toUomBigInt,
        is_active: true,
        uom: { is_active: true },
      },
    });

    if (!toSkuUom) {
      throw new BadRequestException(
        `Đơn vị tính #${toUomId} chưa được cấu hình cho SKU #${skuId}`,
      );
    }

    const factorDecimal = this.fixedFactor(toSkuUom);
    const factor = factorDecimal.toNumber();

    const convertedQuantity = new Prisma.Decimal(baseQuantity)
      .div(factorDecimal)
      .toDecimalPlaces(DECIMAL_LIMIT.SCALE, Prisma.Decimal.ROUND_HALF_UP)
      .toNumber();

    return {
      skuId: Number(skuId),
      toUomId: Number(toUomId),
      baseQuantity,
      factorToBase: factor,
      convertedQuantity,
    };
  }

  /**
   * Lấy hệ số quy đổi giữa 2 đơn vị tính bất kỳ của SKU
   */
  async convertUom(dto: ConvertUomDto): Promise<UomConversionResult> {
    const result = await this.convertExact(dto);
    return {
      ...result,
      skuId: this.legacyId(result.skuId),
      fromUomId: this.legacyId(result.fromUomId),
      toUomId: this.legacyId(result.toUomId),
      originalQuantity: Number(result.originalQuantity),
      factor: Number(result.factor),
      convertedQuantity: Number(result.convertedQuantity),
    };
  }

  private legacyId(value: string) {
    const number = Number(value);
    if (!Number.isSafeInteger(number))
      throw new BadRequestException(
        'ID vượt giới hạn API legacy; dùng uoms/convert-exact',
      );
    return number;
  }

  async convertExact(dto: ConvertUomExactDto) {
    const inputQuantity = exactDecimal(dto.quantity, DECIMAL_LIMIT.SCALE);
    if (inputQuantity.lt('0.0001'))
      throw new BadRequestException('Số lượng phải lớn hơn 0');
    const skuBigInt = BigInt(identifier(dto.skuId));
    const fromUomBigInt = BigInt(identifier(dto.fromUomId));

    const sku = await this.prisma.skus.findUnique({
      where: { id: skuBigInt },
    });
    if (!sku) {
      throw new NotFoundException(`SKU #${dto.skuId} không tồn tại`);
    }

    const fromSkuUom = await this.prisma.sku_uoms.findFirst({
      where: {
        sku_id: skuBigInt,
        uom_id: fromUomBigInt,
        is_active: true,
        uom: { is_active: true },
      },
      include: { uom: true },
    });

    if (!fromSkuUom) {
      throw new BadRequestException(
        `Đơn vị tính nguồn #${dto.fromUomId} chưa được cấu hình cho SKU ${sku.sku_code}`,
      );
    }

    // Xác định toUom: Nếu client truyền toUomId thì dùng, không thì lấy Base UoM
    let toSkuUom: Prisma.sku_uomsGetPayload<{ include: { uom: true } }> | null;
    if (dto.toUomId) {
      toSkuUom = await this.prisma.sku_uoms.findFirst({
        where: {
          sku_id: skuBigInt,
          uom_id: BigInt(identifier(dto.toUomId)),
          is_active: true,
          uom: { is_active: true },
        },
        include: { uom: true },
      });
      if (!toSkuUom) {
        throw new BadRequestException(
          `Đơn vị tính đích #${dto.toUomId} chưa được cấu hình cho SKU ${sku.sku_code}`,
        );
      }
    } else {
      toSkuUom = await this.prisma.sku_uoms.findFirst({
        where: {
          sku_id: skuBigInt,
          is_base: true,
          is_active: true,
          uom: { is_active: true },
        },
        include: { uom: true },
      });
      if (!toSkuUom) {
        throw new BadRequestException(
          `SKU ${sku.sku_code} chưa có Đơn vị tính cơ sở (Base UoM)`,
        );
      }
    }

    const fromFactor = this.fixedFactor(fromSkuUom);
    const toFactor = this.fixedFactor(toSkuUom);

    // Quy đổi: (quantity * fromFactor) / toFactor
    const conversionFactor = fromFactor.div(toFactor);
    const convertedQuantity = inputQuantity
      .mul(fromFactor)
      .div(toFactor)
      .toDecimalPlaces(DECIMAL_LIMIT.SCALE, Prisma.Decimal.ROUND_HALF_UP);

    return {
      skuId: identifier(dto.skuId),
      skuCode: sku.sku_code,
      fromUomId: identifier(dto.fromUomId),
      fromUomCode: fromSkuUom.uom.code,
      toUomId: toSkuUom.uom_id.toString(),
      toUomCode: toSkuUom.uom.code,
      originalQuantity: inputQuantity.toString(),
      factor: conversionFactor
        .toDecimalPlaces(
          DECIMAL_LIMIT.FACTOR_SCALE,
          Prisma.Decimal.ROUND_HALF_UP,
        )
        .toString(),
      convertedQuantity: exactDecimal(
        convertedQuantity,
        DECIMAL_LIMIT.SCALE,
      ).toString(),
      isBaseUom: Boolean(toSkuUom.is_base),
    };
  }

  /**
   * Trả về hệ số quy đổi về baseUom cho 1 UoM của SKU
   */
  async getSkuUomFactor(
    skuId: number | bigint,
    uomId: number | bigint,
  ): Promise<number> {
    const skuUom = await this.prisma.sku_uoms.findFirst({
      where: {
        sku_id: BigInt(skuId),
        uom_id: BigInt(uomId),
        is_active: true,
        uom: { is_active: true },
      },
    });
    if (!skuUom) {
      throw new BadRequestException(
        `Đơn vị tính #${uomId} chưa được cấu hình cho SKU #${skuId}`,
      );
    }
    return this.fixedFactor(skuUom).toNumber();
  }
  private fixedFactor(mapping: {
    conversion_type: string;
    factor_to_base: Prisma.Decimal | null;
  }): Prisma.Decimal {
    if (
      mapping.conversion_type !== 'FIXED' ||
      !mapping.factor_to_base?.greaterThan(0)
    )
      throw new BadRequestException(
        'Đơn vị cần hệ số cố định dương; không tự quy đổi đơn vị biến đổi',
      );
    return mapping.factor_to_base;
  }
}
