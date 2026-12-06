import type { Prisma } from '@prisma/client';

export const OUTBOUND_ORDER_INCLUDE = {
  items: {
    include: {
      sku: true,
      uom: true,
      allocations: {
        include: {
          inventory: { include: { location: true, lot: true } },
          staging_inventory: { include: { location: true } },
          reservation: true,
          staging_reservation: true,
        },
      },
      shortage_actions: true,
      weights: { include: { uom: true } },
    },
    orderBy: { id: 'asc' as const },
  },
  pick_task: {
    include: {
      items: {
        include: { allocation: true },
        orderBy: { sequence: 'asc' as const },
      },
    },
  },
  packages: { include: { items: true } },
  backorders: true,
};

export const MOVEMENT_TASK_INCLUDE = {
  items: {
    include: {
      sku: true,
      lot: true,
      uom: true,
      from_location: true,
      to_location: true,
    },
    orderBy: { id: 'asc' as const },
  },
};

export const RETURN_RECEIPT_INCLUDE = {
  location: true,
  sku: true,
  lot: true,
  movement_type: true,
  creator: { select: { id: true, username: true } },
} as const;

export const AUDIT_USER_SELECT = {
  id: true,
  full_name: true,
  username: true,
  email: true,
} as const;

export const CYCLE_COUNT_INCLUDE = {
  creator: { select: AUDIT_USER_SELECT },
  updater: { select: AUDIT_USER_SELECT },
  location: true,
  items: {
    include: {
      location: true,
      sku: true,
      lot: true,
    },
    orderBy: { id: 'asc' as const },
  },
  adjustment: {
    include: {
      creator: { select: AUDIT_USER_SELECT },
      updater: { select: AUDIT_USER_SELECT },
    },
  },
} as const;

export const ROLE_RESPONSE_SELECT = {
  id: true,
  code: true,
  name: true,
  description: true,
  is_active: true,
  created_at: true,
  updated_at: true,
  role_permissions: {
    where: { permission: { is_active: true } },
    orderBy: { permission: { code: 'asc' } },
    select: {
      permission: {
        select: {
          id: true,
          code: true,
          module: true,
          action: true,
          description: true,
        },
      },
    },
  },
} satisfies Prisma.rolesSelect;

export const PERMISSION_RESPONSE_SELECT = {
  id: true,
  code: true,
  module: true,
  action: true,
  description: true,
} satisfies Prisma.permissionsSelect;

export const USER_RESPONSE_INCLUDE = {
  user_roles: { include: { role: true, warehouse: true } },
} satisfies Prisma.usersInclude;

export const ROLE_ASSIGNMENT_RESPONSE_INCLUDE = {
  role: true,
  warehouse: true,
} satisfies Prisma.user_rolesInclude;

export const ACTIVE_ROLE_RESPONSE_SELECT = {
  id: true,
  code: true,
  name: true,
  description: true,
  role_permissions: {
    where: { permission: { is_active: true } },
    select: {
      permission: {
        select: {
          code: true,
          description: true,
          module: true,
          action: true,
        },
      },
    },
  },
} satisfies Prisma.rolesSelect;
