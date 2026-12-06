import { type RecordStatus } from '@/constants';

export interface Supplier {
  id: number;
  code: string;
  name: string;
  taxCode: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  address: string | null;
  status: RecordStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplierPayload {
  code: string;
  name: string;
  taxCode?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  status: Supplier['status'];
}

export type UpdateSupplierPayload = Partial<Omit<CreateSupplierPayload, 'code'>>;

export interface SkuSupplierPayload {
  skuId: number;
  supplierId: number;
  supplierSkuCode?: string;
  purchasePrice?: number;
  isPreferred: boolean;
}

export interface SkuSupplier {
  id: number;
  skuId: number;
  supplierId: number;
  supplierSkuCode: string | null;
  purchasePrice: number;
  isPreferred: boolean;
  status: RecordStatus;
  sku?: {
    id: number;
    skuCode: string;
    name: string;
  };
  supplier?: Supplier;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateSkuSupplierPayload {
  supplierSkuCode?: string;
  purchasePrice?: number;
  isPreferred?: boolean;
  status?: SkuSupplier['status'];
}
