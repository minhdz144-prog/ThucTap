import { Prisma } from '@prisma/client';

export type InventoryListItem = Prisma.inventoryGetPayload<{
  include: { lot: true };
}>;

export interface InventoryListResult {
  items: InventoryListItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export type InventoryDetailResult = Prisma.inventoryGetPayload<{
  include: {
    sku: true;
    location: true;
    lot: true;
    reservations: true;
  };
}>;
