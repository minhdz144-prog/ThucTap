import {
  AUTH_POLICY,
  AccountLockStatus,
  PRISMA_ERROR,
  QUERY_MODE,
  ROLE_CODE,
  SORT_ORDER,
  STATUS,
} from '../../../common/constant';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUserDto } from './dto/query-location.dto';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AssignRoleDto } from './dto/assign-role.dto';
import { validateForPersistence } from '../../../common/validation';
import {
  CreateUserPersistenceDto,
  RoleAssignmentPersistenceDto,
  RoleRevocationPersistenceDto,
  SoftDeleteUserPersistenceDto,
  UpdateUserPersistenceDto,
  UserLockStatePersistenceDto,
} from './validation/user-persistence.dto';
import {
  ACTIVE_ROLE_RESPONSE_SELECT,
  mapDatabaseUserToResponse,
  mapRoleAssignmentToResponse,
  mapRoleToResponse,
  ROLE_ASSIGNMENT_RESPONSE_INCLUDE,
  USER_RESPONSE_INCLUDE,
  UserListResponse,
  UserResponse,
} from './mappers/user-response.mapper';
import {
  CreateService,
  ReadService,
  RemoveService,
  UpdateService,
} from '../../../common/interfaces';
import {
  AccountRoleScope,
  canAssignAccountRole,
  canManageAccountRoles,
} from '../../../common/helpers/user-account-access.helper';

@Injectable()
export class UserService
  implements
    ReadService<number | bigint, QueryUserDto, UserListResponse, UserResponse>,
    CreateService<CreateUserDto, UserResponse, bigint>,
    UpdateService<number | bigint, UpdateUserDto, UserResponse, bigint>,
    RemoveService<number | bigint, boolean, bigint>
{
  constructor(private readonly prisma: PrismaService) {}

  private async activeAccountRoles(userIds: bigint[]) {
    const assignments = await this.prisma.user_roles.findMany({
      where: {
        user_id: { in: userIds },
        is_active: true,
        role: { is_active: true },
        OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
      },
      select: {
        user_id: true,
        role: { select: { code: true } },
        warehouse_id: true,
      },
    });
    return (userId: bigint): AccountRoleScope[] =>
      assignments
        .filter((assignment) => assignment.user_id === userId)
        .map((assignment) => ({
          role: assignment.role.code,
          warehouseId: assignment.warehouse_id,
        }));
  }

  private async assertCanManageAccount(actorId: bigint, targetId: bigint) {
    const rolesFor = await this.activeAccountRoles([actorId, targetId]);
    const actorRoles = rolesFor(actorId);
    if (
      actorId === targetId ||
      !canManageAccountRoles(actorRoles, rolesFor(targetId))
    ) {
      throw new ForbiddenException(
        'Chỉ được quản lý tài khoản có cấp vai trò thấp hơn trong phạm vi kho được giao.',
      );
    }
    return actorRoles;
  }

  private assertCanAssignRole(
    actorRoles: AccountRoleScope[],
    role: string,
    warehouseId: bigint | null,
  ) {
    if (!canAssignAccountRole(actorRoles, role, warehouseId))
      throw new ForbiddenException(
        'Chỉ được gán vai trò thấp hơn cấp của bạn trong phạm vi kho được giao.',
      );
  }

  async roles() {
    const roles = await this.prisma.roles.findMany({
      where: { is_active: true },
      select: ACTIVE_ROLE_RESPONSE_SELECT,
      orderBy: { code: SORT_ORDER.ASC },
    });

    return roles.map(mapRoleToResponse);
  }

  async assignRole(userId: bigint, dto: AssignRoleDto, actorId: bigint) {
    const user = await this.prisma.users.findUnique({ where: { id: userId } });
    if (!user || user.is_deleted) throw new NotFoundException('User not found');
    const actorRoles = await this.assertCanManageAccount(actorId, userId);
    const role = await this.prisma.roles.findUnique({
      where: { code: dto.role },
    });
    if (!role?.is_active) throw new BadRequestException('Invalid role');
    const warehouseId = dto.warehouseId ? BigInt(dto.warehouseId) : null;
    this.assertCanAssignRole(actorRoles, role.code, warehouseId);
    if (
      warehouseId &&
      !(await this.prisma.warehouses.findUnique({ where: { id: warehouseId } }))
    )
      throw new BadRequestException('Invalid warehouse');
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    const persistenceData = validateForPersistence(
      RoleAssignmentPersistenceDto,
      {
        userId,
        roleId: role.id,
        warehouseId,
        expiresAt,
        actorId,
      },
    );
    const existing = await this.prisma.user_roles.findFirst({
      where: {
        user_id: persistenceData.userId,
        role_id: persistenceData.roleId,
        warehouse_id: persistenceData.warehouseId,
      },
    });
    let assignment;
    if (existing) {
      if (
        existing.is_active &&
        (!existing.expires_at || existing.expires_at > new Date())
      )
        throw new BadRequestException('Role assignment already exists');
      assignment = await this.prisma.withActor(actorId, (tx) =>
        tx.user_roles.update({
          where: { id: existing.id },
          data: {
            is_active: true,
            expires_at: persistenceData.expiresAt,
            updated_by: persistenceData.actorId,
          },
          include: ROLE_ASSIGNMENT_RESPONSE_INCLUDE,
        }),
      );
    } else {
      assignment = await this.prisma.withActor(actorId, (tx) =>
        tx.user_roles.create({
          data: {
            user_id: persistenceData.userId,
            role_id: persistenceData.roleId,
            warehouse_id: persistenceData.warehouseId,
            expires_at: persistenceData.expiresAt,
            created_by: persistenceData.actorId,
            updated_by: persistenceData.actorId,
          },
          include: ROLE_ASSIGNMENT_RESPONSE_INCLUDE,
        }),
      );
    }

    return mapRoleAssignmentToResponse(assignment);
  }

  async revokeRole(userId: bigint, assignmentId: bigint, actorId: bigint) {
    const assignment = await this.prisma.user_roles.findFirst({
      where: { id: assignmentId, user_id: userId },
    });
    if (!assignment) throw new NotFoundException('Role assignment not found');
    await this.assertCanManageAccount(actorId, userId);
    const persistenceData = validateForPersistence(
      RoleRevocationPersistenceDto,
      { assignmentId, actorId },
    );
    await this.prisma.withActor(actorId, (tx) =>
      tx.user_roles.update({
        where: { id: persistenceData.assignmentId },
        data: { is_active: false, updated_by: persistenceData.actorId },
      }),
    );
    return true;
  }

  async lock(id: number | bigint, actorId: bigint) {
    return this.setAccountLockState(id, actorId, STATUS.LOCKED);
  }

  async unlock(id: number | bigint, actorId: bigint) {
    return this.setAccountLockState(id, actorId, STATUS.ACTIVE);
  }

  private async setAccountLockState(
    id: number | bigint,
    actorId: bigint,
    status: AccountLockStatus,
  ) {
    const userId = BigInt(id);
    const existingUser = await this.prisma.users.findUnique({
      where: { id: userId },
      include: USER_RESPONSE_INCLUDE,
    });
    if (!existingUser || existingUser.is_deleted)
      throw new NotFoundException(`User with id ${id} not found`);

    await this.assertCanManageAccount(actorId, userId);

    const alreadyInRequestedState =
      existingUser.status === status &&
      existingUser.locked_until === null &&
      existingUser.failed_login_count === 0;
    if (alreadyInRequestedState) return mapDatabaseUserToResponse(existingUser);

    const persistenceData = validateForPersistence(
      UserLockStatePersistenceDto,
      {
        status,
        failedLoginCount: 0,
        lockedUntil: null,
        actorId,
      },
    );
    const updatedUser = await this.prisma.withActor(actorId, (tx) =>
      tx.users.update({
        where: { id: userId },
        data: {
          status: persistenceData.status,
          failed_login_count: persistenceData.failedLoginCount,
          locked_until: persistenceData.lockedUntil,
          token_version: { increment: 1 },
          updated_by: persistenceData.actorId,
        },
        include: USER_RESPONSE_INCLUDE,
      }),
    );

    return mapDatabaseUserToResponse(updatedUser);
  }

  // Create User
  async create(createUserDto: CreateUserDto, actorId: bigint) {
    const { email, password, name, role, phone, gender, avatar } =
      createUserDto;
    const birthDay = createUserDto.birthDay;
    const warehouseId = createUserDto.warehouseId
      ? BigInt(createUserDto.warehouseId)
      : null;

    const existingUser = await this.prisma.users.findFirst({
      where: { email: { equals: email.trim(), mode: QUERY_MODE.INSENSITIVE } },
    });

    if (existingUser) {
      throw new BadRequestException('Email already exists');
    }

    const passwordHash = await bcrypt.hash(password, AUTH_POLICY.BCRYPT_ROUNDS);

    try {
      const selectedRole = await this.prisma.roles.findUnique({
        where: { code: role ?? ROLE_CODE.STAFF },
      });
      if (!selectedRole?.is_active)
        throw new BadRequestException('Invalid role');
      const rolesFor = await this.activeAccountRoles([actorId]);
      this.assertCanAssignRole(
        rolesFor(actorId),
        selectedRole.code,
        warehouseId,
      );
      if (
        warehouseId &&
        !(await this.prisma.warehouses.findUnique({
          where: { id: warehouseId },
        }))
      )
        throw new BadRequestException('Invalid warehouse');
      const persistenceData = validateForPersistence(CreateUserPersistenceDto, {
        email,
        fullName: name,
        passwordHash,
        phone,
        birthDay: birthDay ? new Date(birthDay) : null,
        gender,
        avatar,
        roleId: selectedRole.id,
        warehouseId,
        actorId,
      });
      const newUser = await this.prisma.withActor(actorId, (tx) =>
        tx.users.create({
          data: {
            email: persistenceData.email,
            full_name: persistenceData.fullName,
            password_hash: persistenceData.passwordHash,
            phone: persistenceData.phone,
            birth_day: persistenceData.birthDay,
            gender: persistenceData.gender,
            avatar: persistenceData.avatar,
            created_by: persistenceData.actorId,
            updated_by: persistenceData.actorId,
            user_roles: {
              create: {
                role_id: persistenceData.roleId,
                warehouse_id: persistenceData.warehouseId,
                created_by: persistenceData.actorId,
                updated_by: persistenceData.actorId,
              },
            },
          },
          include: USER_RESPONSE_INCLUDE,
        }),
      );

      return mapDatabaseUserToResponse(newUser);
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      )
        throw error;
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === PRISMA_ERROR.UNIQUE_CONSTRAINT
      ) {
        throw new BadRequestException(
          'Email or role assignment already exists',
        );
      }
      console.error('Error creating user:', error);
      throw new InternalServerErrorException('Failed to create user');
    }
  }

  // Get All Users
  async findAll(query: QueryUserDto) {
    const { page, pageSize, keyword } = query;

    const skip = (page - 1) * pageSize;

    const where: Prisma.usersWhereInput = {
      is_deleted: false,
    };

    if (keyword && typeof keyword === 'string') {
      where.OR = [
        { full_name: { contains: keyword } },
        { email: { contains: keyword } },
        { phone: { contains: keyword } },
      ];
    }

    const [users, totalItem] = await Promise.all([
      this.prisma.users.findMany({
        skip,
        take: pageSize,
        where,
        orderBy: { id: SORT_ORDER.ASC },
        include: USER_RESPONSE_INCLUDE,
      }),
      this.prisma.users.count({ where }),
    ]);

    return {
      page,
      pageSize,
      totalItem,
      totalPage: Math.ceil(totalItem / pageSize),
      items: users.map(mapDatabaseUserToResponse),
    };
  }

  // Get Detail User
  async findOne(id: number | bigint) {
    const user = await this.prisma.users.findUnique({
      where: { id: BigInt(id) },
      include: USER_RESPONSE_INCLUDE,
    });

    if (!user || user.is_deleted)
      throw new NotFoundException(`User with id ${id} not found`);
    return mapDatabaseUserToResponse(user);
  }

  // Update User
  async update(id: number | bigint, dto: UpdateUserDto, actorId: bigint) {
    const existingUser = await this.prisma.users.findUnique({
      where: { id: BigInt(id) },
    });
    if (!existingUser || existingUser.is_deleted) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    await this.assertCanManageAccount(actorId, BigInt(id));

    if (dto.email && dto.email !== existingUser.email) {
      throw new BadRequestException('Email cannot be updated');
    }

    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, AUTH_POLICY.BCRYPT_ROUNDS)
      : undefined;
    const persistenceData = validateForPersistence(UpdateUserPersistenceDto, {
      fullName: dto.name,
      phone: dto.phone,
      birthDay:
        dto.birthDay !== undefined
          ? dto.birthDay
            ? new Date(dto.birthDay)
            : null
          : undefined,
      gender: dto.gender,
      avatar: dto.avatar,
      passwordHash,
      incrementTokenVersion: Boolean(passwordHash),
      actorId,
    });

    const dataToUpdate: Prisma.usersUncheckedUpdateInput = {
      updated_by: persistenceData.actorId,
    };
    if (persistenceData.fullName !== undefined)
      dataToUpdate.full_name = persistenceData.fullName;
    if (persistenceData.phone !== undefined)
      dataToUpdate.phone = persistenceData.phone;
    if (persistenceData.gender !== undefined)
      dataToUpdate.gender = persistenceData.gender;
    if (persistenceData.avatar !== undefined)
      dataToUpdate.avatar = persistenceData.avatar;
    if (persistenceData.birthDay !== undefined)
      dataToUpdate.birth_day = persistenceData.birthDay;
    if (persistenceData.passwordHash) {
      dataToUpdate.password_hash = persistenceData.passwordHash;
      dataToUpdate.token_version = { increment: 1 };
    }

    try {
      const updatedUser = await this.prisma.withActor(actorId, (tx) =>
        tx.users.update({
          where: { id: BigInt(id) },
          data: dataToUpdate,
          include: USER_RESPONSE_INCLUDE,
        }),
      );
      return mapDatabaseUserToResponse(updatedUser);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === PRISMA_ERROR.UNIQUE_CONSTRAINT
      ) {
        throw new BadRequestException('Email or unique field already exists');
      }
      console.error('Error updating user:', error);
      throw new InternalServerErrorException('Failed to update user');
    }
  }

  // Delete User
  async remove(id: number | bigint, actorId: bigint) {
    const existingUser = await this.prisma.users.findUnique({
      where: { id: BigInt(id) },
    });
    if (!existingUser || existingUser.is_deleted)
      throw new NotFoundException(`User with id ${id} not found`);

    await this.assertCanManageAccount(actorId, BigInt(id));

    const persistenceData = validateForPersistence(
      SoftDeleteUserPersistenceDto,
      { userId: BigInt(id), deletedAt: new Date(), actorId },
    );
    await this.prisma.withActor(actorId, (tx) =>
      tx.users.update({
        where: { id: persistenceData.userId },
        data: {
          is_deleted: true,
          deleted_at: persistenceData.deletedAt,
          deleted_by: persistenceData.actorId,
          updated_by: persistenceData.actorId,
        },
      }),
    );

    return true;
  }
}
