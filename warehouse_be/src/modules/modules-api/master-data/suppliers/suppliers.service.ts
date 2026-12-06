import {
  PRISMA_ERROR,
  QUERY_MODE,
  SORT_ORDER,
  STATUS,
} from '../../../../common/constant';

import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';
import {
  CreateSupplierDto,
  UpdateSupplierDto,
  CreateSkuSupplierDto,
  UpdateSkuSupplierDto,
} from '../dto/supplier.dto';
import {
  mapSupplierToCamelCase,
  mapSkuSupplierToCamelCase,
} from '../helpers/mapper.helper';

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllSuppliers(keyword?: string) {
    const where: any = {};
    if (keyword) {
      where.OR = [
        { code: { contains: keyword, mode: QUERY_MODE.INSENSITIVE } },
        { name: { contains: keyword, mode: QUERY_MODE.INSENSITIVE } },
        { tax_code: { contains: keyword, mode: QUERY_MODE.INSENSITIVE } },
      ];
    }
    const items = await this.prisma.suppliers.findMany({
      where,
      orderBy: { created_at: SORT_ORDER.DESC },
    });
    return items.map(mapSupplierToCamelCase);
  }

  async findOneSupplier(id: number) {
    const item = await this.prisma.suppliers.findUnique({
      where: { id: BigInt(id) },
    });
    if (!item) throw new NotFoundException(`Supplier #${id} not found`);
    return mapSupplierToCamelCase(item);
  }

  async createSupplier(dto: CreateSupplierDto, userId?: number) {
    const existCode = await this.prisma.suppliers.findUnique({
      where: { code: dto.code },
    });
    if (existCode)
      throw new BadRequestException(
        `Supplier code '${dto.code}' already exists`,
      );

    if (dto.taxCode) {
      const existTax = await this.prisma.suppliers.findUnique({
        where: { tax_code: dto.taxCode },
      });
      if (existTax)
        throw new BadRequestException(
          `Supplier tax code '${dto.taxCode}' already exists`,
        );
    }

    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const data: any = {
      code: dto.code,
      name: dto.name,
      tax_code: dto.taxCode,
      contact_name: dto.contactName,
      contact_email: dto.contactEmail,
      contact_phone: dto.contactPhone,
      address: dto.address,
      status: dto.status || STATUS.ACTIVE,
      created_by: actorId,
      updated_by: actorId,
    };

    const created = await this.prisma.withActor(actorId, (tx) =>
      tx.suppliers.create({ data }),
    );
    return mapSupplierToCamelCase(created);
  }

  async updateSupplier(id: number, dto: UpdateSupplierDto, userId?: number) {
    const item = await this.prisma.suppliers.findUnique({
      where: { id: BigInt(id) },
    });
    if (!item) throw new NotFoundException(`Supplier #${id} not found`);

    if (dto.taxCode && dto.taxCode !== item.tax_code) {
      const existTax = await this.prisma.suppliers.findUnique({
        where: { tax_code: dto.taxCode },
      });
      if (existTax)
        throw new BadRequestException(
          `Supplier tax code '${dto.taxCode}' already exists`,
        );
    }

    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const updateData: any = {};
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.taxCode !== undefined) updateData.tax_code = dto.taxCode;
    if (dto.contactName !== undefined)
      updateData.contact_name = dto.contactName;
    if (dto.contactEmail !== undefined)
      updateData.contact_email = dto.contactEmail;
    if (dto.contactPhone !== undefined)
      updateData.contact_phone = dto.contactPhone;
    if (dto.address !== undefined) updateData.address = dto.address;
    if (dto.status !== undefined) updateData.status = dto.status;
    updateData.updated_by = actorId;

    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.suppliers.update({
        where: { id: BigInt(id) },
        data: updateData,
      }),
    );
    return mapSupplierToCamelCase(updated);
  }

  async deleteSupplier(id: number, userId?: number) {
    const item = await this.prisma.suppliers.findUnique({
      where: { id: BigInt(id) },
    });
    if (!item) throw new NotFoundException(`Supplier #${id} not found`);

    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.suppliers.update({
        where: { id: BigInt(id) },
        data: {
          status: STATUS.INACTIVE,
          updated_by: actorId,
        },
      }),
    );
    return mapSupplierToCamelCase(updated);
  }

  // =============================================================
  // SKU - SUPPLIER MAPPING & PURCHASE PRICE LIST (BẢNG GIÁ NHẬP)
  // =============================================================

  async findAllSkuSuppliers(
    skuId?: number,
    supplierId?: number,
    includeInactive = false,
  ) {
    const where: any = includeInactive ? {} : { status: STATUS.ACTIVE };
    if (skuId) where.sku_id = BigInt(skuId);
    if (supplierId) where.supplier_id = BigInt(supplierId);

    const items = await this.prisma.sku_suppliers.findMany({
      where,
      include: { sku: true, supplier: true },
      orderBy: { created_at: SORT_ORDER.DESC },
    });
    return items.map(mapSkuSupplierToCamelCase);
  }

  async findOneSkuSupplier(id: number) {
    const item = await this.prisma.sku_suppliers.findUnique({
      where: { id: BigInt(id) },
      include: { sku: true, supplier: true },
    });
    if (!item)
      throw new NotFoundException(`SKU-Supplier mapping #${id} not found`);
    return mapSkuSupplierToCamelCase(item);
  }

  async createSkuSupplier(dto: CreateSkuSupplierDto, userId?: number) {
    await this.ensureActiveSkuSupplierParents(dto.skuId, dto.supplierId);
    const exist = await this.prisma.sku_suppliers.findFirst({
      where: {
        sku_id: BigInt(dto.skuId),
        supplier_id: BigInt(dto.supplierId),
      },
    });
    if (exist)
      throw new BadRequestException(
        `Mapping between SKU #${dto.skuId} and Supplier #${dto.supplierId} already exists`,
      );

    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const data: any = {
      sku_id: BigInt(dto.skuId),
      supplier_id: BigInt(dto.supplierId),
      supplier_sku_code: dto.supplierSkuCode,
      purchase_price: dto.purchasePrice ?? 0,
      is_preferred: dto.isPreferred ?? false,
      created_by: actorId,
      updated_by: actorId,
    };

    let created;
    try {
      created = await this.prisma.withActor(actorId, (tx) =>
        tx.sku_suppliers.create({ data }),
      );
    } catch (error) {
      this.rethrowMappingConstraint(error);
    }

    const fullItem = await this.prisma.sku_suppliers.findUnique({
      where: { id: created.id },
      include: { sku: true, supplier: true },
    });

    return mapSkuSupplierToCamelCase(fullItem);
  }

  async updateSkuSupplier(
    id: number,
    dto: UpdateSkuSupplierDto,
    userId?: number,
  ) {
    const item = await this.prisma.sku_suppliers.findUnique({
      where: { id: BigInt(id) },
    });
    if (!item)
      throw new NotFoundException(`SKU-Supplier mapping #${id} not found`);
    if (dto.status === STATUS.ACTIVE)
      await this.ensureActiveSkuSupplierParents(
        Number(item.sku_id),
        Number(item.supplier_id),
      );

    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const updateData: any = {};
    if (dto.supplierSkuCode !== undefined)
      updateData.supplier_sku_code = dto.supplierSkuCode;
    if (dto.purchasePrice !== undefined)
      updateData.purchase_price = dto.purchasePrice;
    if (dto.isPreferred !== undefined)
      updateData.is_preferred = dto.isPreferred;
    if (dto.status !== undefined) updateData.status = dto.status;
    updateData.updated_by = actorId;

    try {
      await this.prisma.withActor(actorId, (tx) =>
        tx.sku_suppliers.update({
          where: { id: BigInt(id) },
          data: updateData,
        }),
      );
    } catch (error) {
      this.rethrowMappingConstraint(error);
    }

    const fullItem = await this.prisma.sku_suppliers.findUnique({
      where: { id: BigInt(id) },
      include: { sku: true, supplier: true },
    });

    return mapSkuSupplierToCamelCase(fullItem);
  }

  async deleteSkuSupplier(id: number, userId?: number) {
    const item = await this.prisma.sku_suppliers.findUnique({
      where: { id: BigInt(id) },
    });
    if (!item)
      throw new NotFoundException(`SKU-Supplier mapping #${id} not found`);

    const actorId =
      userId === undefined ? this.prisma.currentActorId() : BigInt(userId);
    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.sku_suppliers.update({
        where: { id: BigInt(id) },
        data: {
          status: STATUS.INACTIVE,
          updated_by: actorId,
        },
      }),
    );

    const fullItem = await this.prisma.sku_suppliers.findUnique({
      where: { id: updated.id },
      include: { sku: true, supplier: true },
    });

    return mapSkuSupplierToCamelCase(fullItem);
  }

  private async ensureActiveSkuSupplierParents(
    skuId: number,
    supplierId: number,
  ) {
    const [sku, supplier] = await Promise.all([
      this.prisma.skus.findUnique({
        where: { id: BigInt(skuId) },
        select: { status: true },
      }),
      this.prisma.suppliers.findUnique({
        where: { id: BigInt(supplierId) },
        select: { status: true },
      }),
    ]);
    if (sku?.status !== STATUS.ACTIVE || supplier?.status !== STATUS.ACTIVE)
      throw new BadRequestException('SKU and supplier must both be active');
  }

  private rethrowMappingConstraint(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === PRISMA_ERROR.UNIQUE_CONSTRAINT
    )
      throw new ConflictException(
        'SKU–supplier link already exists or another supplier is preferred for this SKU',
      );
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === PRISMA_ERROR.FOREIGN_KEY_CONSTRAINT
    )
      throw new BadRequestException('SKU or supplier does not exist');
    throw error;
  }
}
