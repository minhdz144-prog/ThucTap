import { Prisma } from '@prisma/client';
import { masterDataActorId } from '../helpers/actor.helper';
import { SORT_ORDER, STATUS } from '../../../../common/constant';

import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateUomDto,
  UpdateUomDto,
} from '../dto/category-uom.dto';
import {
  mapCategoryToCamelCase,
  mapUomToCamelCase,
} from '../helpers/mapper.helper';
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  // ================= Categories =================
  async findAllCategories() {
    const items = await this.prisma.categories.findMany({
      where: { status: STATUS.ACTIVE },
      orderBy: { created_at: SORT_ORDER.DESC },
    });
    return items.map(mapCategoryToCamelCase);
  }

  async findOneCategory(id: number) {
    const item = await this.prisma.categories.findUnique({
      where: { id: BigInt(id), status: STATUS.ACTIVE },
    });
    if (!item) throw new NotFoundException(`Category #${id} not found`);
    return mapCategoryToCamelCase(item);
  }

  async createCategory(dto: CreateCategoryDto, userId?: number) {
    const exist = await this.prisma.categories.findUnique({
      where: { code: dto.code },
    });
    if (exist)
      throw new BadRequestException(
        `Category code '${dto.code}' already exists`,
      );

    const actorId = masterDataActorId(this.prisma, userId);
    const data: Prisma.categoriesUncheckedCreateInput = {
      code: dto.code,
      name: dto.name,
      description: dto.description,
      status: dto.status || STATUS.ACTIVE,
      created_by: actorId,
      updated_by: actorId,
    };

    const created = await this.prisma.withActor(actorId, (tx) =>
      tx.categories.create({ data }),
    );
    return mapCategoryToCamelCase(created);
  }

  async updateCategory(id: number, dto: UpdateCategoryDto, userId?: number) {
    await this.findOneCategory(id);
    const actorId = masterDataActorId(this.prisma, userId);
    const data: Prisma.categoriesUncheckedUpdateInput = {
      name: dto.name,
      description: dto.description,
      status: dto.status,
      updated_by: actorId,
    };

    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.categories.update({
        where: { id: BigInt(id) },
        data,
      }),
    );
    return mapCategoryToCamelCase(updated);
  }

  async deactivateCategory(id: number, userId?: number) {
    await this.findOneCategory(id);
    const actorId = masterDataActorId(this.prisma, userId);
    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.categories.update({
        where: { id: BigInt(id) },
        data: { status: STATUS.INACTIVE, updated_by: actorId },
      }),
    );
    return mapCategoryToCamelCase(updated);
  }

  // ================= UoMs =================
  async findAllUoms() {
    const items = await this.prisma.uoms.findMany({
      where: { is_active: true },
      orderBy: { code: SORT_ORDER.ASC },
    });
    return items.map(mapUomToCamelCase);
  }

  async findOneUom(id: number) {
    const item = await this.prisma.uoms.findFirst({
      where: { id: BigInt(id), is_active: true },
    });
    if (!item) throw new NotFoundException(`UoM #${id} not found`);
    return mapUomToCamelCase(item);
  }

  async createUom(dto: CreateUomDto, userId?: number) {
    const exist = await this.prisma.uoms.findUnique({
      where: { code: dto.code },
    });
    if (exist)
      throw new BadRequestException(`UoM code '${dto.code}' already exists`);

    const actorId = masterDataActorId(this.prisma, userId);
    const data: any = {
      code: dto.code,
      name: dto.name,
      uom_type: dto.uomType,
      decimal_scale: dto.decimalScale ?? 4,
      is_active: dto.isActive ?? true,
      created_by: actorId,
      updated_by: actorId,
    };

    const created = await this.prisma.withActor(actorId, (tx) =>
      tx.uoms.create({ data }),
    );
    return mapUomToCamelCase(created);
  }

  async updateUom(id: number, dto: UpdateUomDto, userId?: number) {
    await this.findOneUom(id);
    const actorId = masterDataActorId(this.prisma, userId);
    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.uoms.update({
        where: { id: BigInt(id) },
        data: {
          name: dto.name,
          uom_type: dto.uomType,
          decimal_scale: dto.decimalScale,
          updated_by: actorId,
        },
      }),
    );
    return mapUomToCamelCase(updated);
  }

  async deactivateUom(id: number, userId?: number) {
    await this.findOneUom(id);
    const actorId = masterDataActorId(this.prisma, userId);
    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.uoms.update({
        where: { id: BigInt(id) },
        data: { is_active: false, updated_by: actorId },
      }),
    );
    return mapUomToCamelCase(updated);
  }
}
