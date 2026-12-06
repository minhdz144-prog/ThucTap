import { PRISMA_ERROR, SORT_ORDER } from '../../../common/constant';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import {
  AssignRolePermissionsDto,
  CreateRoleDto,
  UpdateRoleDto,
} from './dto/role.dto';
import { validateForPersistence } from '../../../common/validation';
import {
  AssignRolePermissionsPersistenceDto,
  CreateRolePersistenceDto,
  UpdateRolePersistenceDto,
} from './validation/role-persistence.dto';
import {
  mapPermissionToResponse,
  mapRoleToResponse,
  PERMISSION_RESPONSE_SELECT,
  ROLE_RESPONSE_SELECT,
} from './mappers/role-response.mapper';

@Injectable()
export class RoleService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const roles = await this.prisma.roles.findMany({
      select: ROLE_RESPONSE_SELECT,
      orderBy: { code: SORT_ORDER.ASC },
    });
    return roles.map(mapRoleToResponse);
  }

  async findOne(id: bigint) {
    const role = await this.prisma.roles.findUnique({
      where: { id },
      select: ROLE_RESPONSE_SELECT,
    });
    if (!role) throw new NotFoundException('Role not found');
    return mapRoleToResponse(role);
  }

  async findPermissions() {
    const permissions = await this.prisma.permissions.findMany({
      where: { is_active: true },
      select: PERMISSION_RESPONSE_SELECT,
      orderBy: [{ module: SORT_ORDER.ASC }, { action: SORT_ORDER.ASC }],
    });
    return permissions.map(mapPermissionToResponse);
  }

  async create(dto: CreateRoleDto, actorId: bigint) {
    const persistenceData = validateForPersistence(CreateRolePersistenceDto, {
      code: dto.code,
      name: dto.name,
      description: dto.description,
      actorId,
    });

    try {
      const role = await this.prisma.withActor(actorId, async (tx) => {
        const permissionIds = await this.resolvePermissionIds(
          tx,
          dto.permissionCodes ?? [],
        );
        const created = await tx.roles.create({
          data: {
            code: persistenceData.code,
            name: persistenceData.name,
            description: persistenceData.description,
            created_by: persistenceData.actorId,
            updated_by: persistenceData.actorId,
          },
          select: { id: true },
        });
        if (permissionIds.length) {
          await tx.role_permissions.createMany({
            data: permissionIds.map((permissionId) => ({
              role_id: created.id,
              permission_id: permissionId,
              created_by: persistenceData.actorId,
              updated_by: persistenceData.actorId,
            })),
            skipDuplicates: true,
          });
        }
        return tx.roles.findUniqueOrThrow({
          where: { id: created.id },
          select: ROLE_RESPONSE_SELECT,
        });
      });
      return mapRoleToResponse(role);
    } catch (error) {
      this.rethrowKnownWriteError(error);
    }
  }

  async update(id: bigint, dto: UpdateRoleDto, actorId: bigint) {
    if (
      dto.name === undefined &&
      dto.description === undefined &&
      dto.isActive === undefined
    )
      throw new BadRequestException('At least one role field is required');

    await this.ensureRoleExists(id);
    const persistenceData = validateForPersistence(UpdateRolePersistenceDto, {
      name: dto.name,
      description: dto.description,
      isActive: dto.isActive,
      actorId,
    });
    const data: Prisma.rolesUncheckedUpdateInput = {
      updated_by: persistenceData.actorId,
    };
    if (persistenceData.name !== undefined) data.name = persistenceData.name;
    if (persistenceData.description !== undefined)
      data.description = persistenceData.description;
    if (persistenceData.isActive !== undefined)
      data.is_active = persistenceData.isActive;

    try {
      const role = await this.prisma.withActor(actorId, async (tx) => {
        if (persistenceData.isActive === false)
          await this.ensureNoActiveAssignments(tx, id);
        return tx.roles.update({
          where: { id },
          data,
          select: ROLE_RESPONSE_SELECT,
        });
      });
      return mapRoleToResponse(role);
    } catch (error) {
      this.rethrowKnownWriteError(error);
    }
  }

  async remove(id: bigint, actorId: bigint) {
    const role = await this.prisma.roles.findUnique({
      where: { id },
      select: { id: true, is_active: true },
    });
    if (!role || !role.is_active)
      throw new NotFoundException('Active role not found');

    try {
      const updated = await this.prisma.withActor(actorId, async (tx) => {
        await this.ensureNoActiveAssignments(tx, id);
        return tx.roles.update({
          where: { id },
          data: { is_active: false, updated_by: actorId },
          select: ROLE_RESPONSE_SELECT,
        });
      });
      return mapRoleToResponse(updated);
    } catch (error) {
      this.rethrowKnownWriteError(error);
    }
  }

  private async ensureNoActiveAssignments(
    tx: Pick<Prisma.TransactionClient, 'user_roles'>,
    roleId: bigint,
  ) {
    const assignment = await tx.user_roles.findFirst({
      where: { role_id: roleId, is_active: true, user: { is_deleted: false } },
      select: { id: true },
    });
    if (assignment)
      throw new ConflictException(
        'Role is assigned to active users. Revoke the assignments before deactivating it.',
      );
  }

  async assignPermissions(
    id: bigint,
    dto: AssignRolePermissionsDto,
    actorId: bigint,
  ) {
    await this.ensureRoleExists(id);
    const permissionIds = await this.resolvePermissionIds(
      this.prisma,
      dto.permissionCodes,
    );

    const persistenceData = validateForPersistence(
      AssignRolePermissionsPersistenceDto,
      {
        roleId: id,
        permissionIds,
        actorId,
      },
    );

    const role = await this.prisma.withActor(actorId, async (tx) => {
      const permissionFilter = persistenceData.permissionIds.length
        ? { notIn: persistenceData.permissionIds }
        : undefined;
      await tx.role_permissions.deleteMany({
        where: {
          role_id: persistenceData.roleId,
          ...(permissionFilter ? { permission_id: permissionFilter } : {}),
        },
      });
      if (persistenceData.permissionIds.length)
        await tx.role_permissions.createMany({
          data: persistenceData.permissionIds.map((permissionId) => ({
            role_id: persistenceData.roleId,
            permission_id: permissionId,
            created_by: persistenceData.actorId,
            updated_by: persistenceData.actorId,
          })),
          skipDuplicates: true,
        });
      return tx.roles.update({
        where: { id: persistenceData.roleId },
        data: { updated_by: persistenceData.actorId },
        select: ROLE_RESPONSE_SELECT,
      });
    });

    return mapRoleToResponse(role);
  }

  private async ensureRoleExists(id: bigint) {
    const role = await this.prisma.roles.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!role) throw new NotFoundException('Role not found');
  }

  private async resolvePermissionIds(
    db: Pick<Prisma.TransactionClient, 'permissions'>,
    permissionCodes: string[],
  ): Promise<bigint[]> {
    const requestedCodes = [...new Set(permissionCodes)];
    if (!requestedCodes.length) return [];
    const permissions = await db.permissions.findMany({
      where: { code: { in: requestedCodes }, is_active: true },
      select: { id: true, code: true },
    });
    if (permissions.length !== requestedCodes.length) {
      const foundCodes = new Set(permissions.map(({ code }) => code));
      throw new BadRequestException({
        message: 'One or more permissions are invalid or inactive',
        invalidPermissionCodes: requestedCodes.filter(
          (code) => !foundCodes.has(code),
        ),
      });
    }
    return permissions.map(({ id }) => id);
  }

  private rethrowKnownWriteError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === PRISMA_ERROR.UNIQUE_CONSTRAINT
    )
      throw new ConflictException('Role code already exists');
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === PRISMA_ERROR.RECORD_NOT_FOUND
    )
      throw new NotFoundException('Role not found');
    throw error;
  }
}
