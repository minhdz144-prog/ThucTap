import {
  BARCODE_FORMAT,
  QUERY_MODE,
  SORT_ORDER,
  STATUS,
  WEIGHT_MODE,
} from '../../../../common/constant';

import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';
import {
  CreateSkuDto,
  UpdateSkuDto,
  CreateBarcodeDto,
  SkuUnitDto,
} from '../dto/sku-barcode.dto';
import {
  mapSkuToCamelCase,
  mapBarcodeToCamelCase,
} from '../helpers/mapper.helper';
import { validateBarcodeValue, type BarcodeFormat } from './barcode-format';
import { Prisma } from '@prisma/client';
import { validateForPersistence } from '../../../../common/validation/validation.package';

@Injectable()
export class SkusService {
  constructor(private readonly prisma: PrismaService) {}

  // ================= SKUs =================
  async findAllSkus(query?: { categoryId?: number; keyword?: string }) {
    const where: any = {};
    if (query?.categoryId) where.category_id = BigInt(query.categoryId);
    if (query?.keyword) {
      where.OR = [
        { sku_code: { contains: query.keyword, mode: QUERY_MODE.INSENSITIVE } },
        { name: { contains: query.keyword, mode: QUERY_MODE.INSENSITIVE } },
      ];
    }

    const items = await this.prisma.skus.findMany({
      where,
      include: {
        category: true,
        sku_uoms: {
          include: { sku_barcodes: true, uom: true },
        },
      },
      orderBy: { created_at: SORT_ORDER.DESC },
    });
    return items.map(mapSkuToCamelCase);
  }

  async findOneSku(id: number) {
    const item = await this.prisma.skus.findUnique({
      where: { id: BigInt(id) },
      include: {
        category: true,
        sku_uoms: {
          include: { sku_barcodes: true, uom: true },
        },
      },
    });
    if (!item) throw new NotFoundException(`SKU #${id} not found`);
    return mapSkuToCamelCase(item);
  }

  async createSku(dto: CreateSkuDto, userId?: number) {
    dto = validateForPersistence(CreateSkuDto, dto);
    const exist = await this.prisma.skus.findUnique({
      where: { sku_code: dto.skuCode },
    });
    if (exist)
      throw new BadRequestException(`SKU Code '${dto.skuCode}' already exists`);

    let uomIdBigInt: bigint;
    if (dto.uomId) {
      uomIdBigInt = BigInt(dto.uomId);
      const baseUom = await this.prisma.uoms.findUnique({
        where: { id: uomIdBigInt },
      });
      if (!baseUom?.is_active)
        throw new BadRequestException('Chọn đơn vị cơ sở đang hoạt động');
    } else {
      const firstUom = await this.prisma.uoms.findFirst({
        where: { is_active: true },
      });
      if (!firstUom)
        throw new BadRequestException('Chưa có đơn vị tính cơ sở hoạt động');
      uomIdBigInt = firstUom.id;
    }

    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const data: Prisma.skusUncheckedCreateInput = {
      sku_code: dto.skuCode,
      name: dto.name,
      category_id: dto.categoryId ? BigInt(dto.categoryId) : null,
      description: dto.description,
      image_url: dto.imageUrl,
      status: dto.status || STATUS.ACTIVE,
      is_lot_tracked: dto.isLotTracked ?? false,
      is_expiry_tracked: dto.isExpiryTracked ?? false,
      is_catch_weight: dto.isCatchWeight ?? false,
      default_shelf_life_days: dto.defaultShelfLifeDays,
      weight_per_base_unit: dto.weightPerBaseUnit,
      volume_per_base_unit: dto.volumePerBaseUnit,
      created_by: actorId,
      updated_by: actorId,
    };

    const created = await this.prisma.withActor(actorId, async (tx) => {
      const newSku = await tx.skus.create({
        data,
        include: { category: true },
      });

      // Create base SKU-UoM record inside same transaction to satisfy wms_active_sku_base_uom trigger
      await tx.sku_uoms.create({
        data: {
          sku_id: newSku.id,
          uom_id: uomIdBigInt,
          is_base: true,
          conversion_type: WEIGHT_MODE.FIXED,
          factor_to_base: 1,
          is_active: true,
          created_by: actorId,
          updated_by: actorId,
        },
      });
      if (dto.units)
        await this.saveUnits(tx, newSku.id, uomIdBigInt, dto.units, actorId);
      return tx.skus.findUniqueOrThrow({
        where: { id: newSku.id },
        include: {
          category: true,
          sku_uoms: { include: { uom: true, sku_barcodes: true } },
        },
      });
    });

    return mapSkuToCamelCase(created);
  }

  async updateSku(id: number, dto: UpdateSkuDto, userId?: number) {
    dto = validateForPersistence(UpdateSkuDto, dto);
    await this.findOneSku(id);
    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const data: Prisma.skusUncheckedUpdateInput = {
      name: dto.name,
      image_url: dto.imageUrl,
      is_lot_tracked: dto.isLotTracked,
      is_expiry_tracked: dto.isExpiryTracked,
      category_id: dto.categoryId ? BigInt(dto.categoryId) : undefined,
      status: dto.status,
      default_shelf_life_days: dto.defaultShelfLifeDays,
      weight_per_base_unit: dto.weightPerBaseUnit,
      volume_per_base_unit: dto.volumePerBaseUnit,
      updated_by: actorId,
    };

    const updated = await this.prisma.withActor(actorId, async (tx) => {
      if (dto.units) {
        const base = await tx.sku_uoms.findFirst({
          where: { sku_id: BigInt(id), is_base: true, is_active: true },
        });
        if (!base)
          throw new BadRequestException('SKU chưa có đơn vị cơ sở hoạt động');
        await this.saveUnits(tx, BigInt(id), base.uom_id, dto.units, actorId);
      }
      return tx.skus.update({
        where: { id: BigInt(id) },
        data,
        include: {
          category: true,
          sku_uoms: { include: { uom: true, sku_barcodes: true } },
        },
      });
    });
    return mapSkuToCamelCase(updated);
  }

  private async saveUnits(
    tx: Prisma.TransactionClient,
    skuId: bigint,
    baseUomId: bigint,
    units: SkuUnitDto[],
    actorId: bigint,
  ) {
    if (new Set(units.map((unit) => unit.uomId)).size !== units.length)
      throw new BadRequestException('Mỗi đơn vị chỉ được cấu hình một lần');
    for (const unit of units) {
      const uomId = BigInt(unit.uomId);
      if (uomId === baseUomId)
        throw new BadRequestException(
          'Đơn vị cơ sở luôn có hệ số 1, không thể thay đổi',
        );
      const uom = await tx.uoms.findUnique({ where: { id: uomId } });
      if (!uom || (!uom.is_active && unit.isActive !== false))
        throw new BadRequestException('Chọn đơn vị tính đang hoạt động');
      const old = await tx.sku_uoms.findUnique({
        where: { sku_id_uom_id: { sku_id: skuId, uom_id: uomId } },
      });
      if (old && old.conversion_type !== WEIGHT_MODE.FIXED)
        throw new BadRequestException(
          'Không thể đổi đơn vị cân biến đổi thành hệ số cố định',
        );
      const factor = new Prisma.Decimal(unit.factorToBase);
      const changingFactor = old && !old.factor_to_base?.equals(factor);
      const disabling = old?.is_active && unit.isActive === false;
      if (changingFactor || disabling) {
        const [receipts, orders, movements] = await Promise.all([
          tx.receipt_lines.count({
            where: {
              sku_id: skuId,
              uom_id: uomId,
              ...(changingFactor ? {} : { receipt: { status: STATUS.DRAFT } }),
            },
          }),
          tx.outbound_order_lines.count({
            where: {
              sku_id: skuId,
              uom_id: uomId,
              ...(changingFactor
                ? {}
                : {
                    order: {
                      status: { notIn: [STATUS.SHIPPED, STATUS.CANCELLED] },
                    },
                  }),
            },
          }),
          tx.movement_task_lines.count({
            where: {
              sku_id: skuId,
              uom_id: uomId,
              ...(changingFactor
                ? {}
                : {
                    task: {
                      status: { in: [STATUS.REQUESTED, STATUS.IN_PROGRESS] },
                    },
                  }),
            },
          }),
        ]);
        if (receipts + orders + movements > 0)
          throw new BadRequestException(
            changingFactor
              ? 'Đơn vị đã được dùng trên chứng từ; không thể đổi hệ số lịch sử'
              : 'Đơn vị đang được dùng trên chứng từ chưa hoàn tất; không thể vô hiệu hóa',
          );
      }
      await tx.sku_uoms.upsert({
        where: { sku_id_uom_id: { sku_id: skuId, uom_id: uomId } },
        create: {
          sku_id: skuId,
          uom_id: uomId,
          is_base: false,
          conversion_type: WEIGHT_MODE.FIXED,
          factor_to_base: factor,
          is_active: unit.isActive ?? true,
          created_by: actorId,
          updated_by: actorId,
        },
        update: {
          factor_to_base: factor,
          is_active: unit.isActive ?? true,
          updated_by: actorId,
        },
      });
    }
  }

  // ================= Barcodes =================
  async findBarcodeTargets() {
    const skus = await this.prisma.skus.findMany({
      where: { status: STATUS.ACTIVE },
      select: {
        id: true,
        sku_code: true,
        name: true,
        sku_uoms: {
          where: { is_active: true, uom: { is_active: true } },
          select: {
            id: true,
            uom_id: true,
            is_base: true,
            uom: { select: { code: true, name: true } },
          },
        },
      },
      orderBy: { sku_code: SORT_ORDER.ASC },
    });

    return skus
      .filter((sku) => sku.sku_uoms.length > 0)
      .map((sku) => ({
        skuId: Number(sku.id),
        skuCode: sku.sku_code,
        skuName: sku.name,
        units: sku.sku_uoms
          .map((unit) => ({
            skuUomId: Number(unit.id),
            uomId: Number(unit.uom_id),
            uomCode: unit.uom.code,
            uomName: unit.uom.name,
            isBase: unit.is_base,
          }))
          .sort(
            (first, second) => Number(second.isBase) - Number(first.isBase),
          ),
      }));
  }

  async createBarcode(dto: CreateBarcodeDto, userId?: number) {
    const barcode = dto.barcode.trim();
    const barcodeType = (dto.barcodeType ??
      BARCODE_FORMAT.EAN13) as BarcodeFormat;
    const formatError = validateBarcodeValue(barcode, barcodeType);
    if (formatError) throw new BadRequestException(formatError);

    const target = await this.prisma.sku_uoms.findFirst({
      where: {
        id: BigInt(dto.skuUomId),
        is_active: true,
        sku: { status: STATUS.ACTIVE },
        uom: { is_active: true },
      },
      select: { id: true },
    });
    if (!target)
      throw new BadRequestException(
        'SKU hoặc đơn vị tính không còn hoạt động.',
      );

    const exist = await this.prisma.sku_barcodes.findUnique({
      where: { barcode },
    });
    if (exist)
      throw new BadRequestException(`Mã vạch '${barcode}' đã tồn tại.`);

    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const data: any = {
      sku_uom_id: BigInt(dto.skuUomId),
      barcode,
      barcode_type: barcodeType,
      is_primary: dto.isPrimary ?? false,
      created_by: actorId,
      updated_by: actorId,
    };

    const created = await this.prisma.withActor(actorId, (tx) =>
      tx.sku_barcodes.create({ data }),
    );
    return mapBarcodeToCamelCase(created);
  }
}
