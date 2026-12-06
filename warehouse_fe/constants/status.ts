import { FILTER_VALUE } from './domain';
import type { ValueOf } from './types';
export const RECORD_STATUS = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
} as const;
export type RecordStatus = ValueOf<typeof RECORD_STATUS>;
export const SKU_STATUS = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
} as const;
export type SkuStatus = ValueOf<typeof SKU_STATUS>;
export const RECEIPT_STATUS = {
  DRAFT: 'DRAFT',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
} as const;
export type ReceiptStatus = ValueOf<typeof RECEIPT_STATUS>;
export const ORDER_STATUS = {
  DRAFT: 'DRAFT',
  ALLOCATED: 'ALLOCATED',
  SHORTAGE: 'SHORTAGE',
  RESERVED: 'RESERVED',
  PICKING: 'PICKING',
  STAGED: 'STAGED',
  PACKING: 'PACKING',
  PACKED: 'PACKED',
  PARTIALLY_SHIPPED: 'PARTIALLY_SHIPPED',
  SHIPPED: 'SHIPPED',
  CANCELLED: 'CANCELLED',
} as const;
export type OrderStatus = ValueOf<typeof ORDER_STATUS>;
export const PICK_TASK_STATUS = {
  REQUESTED: 'REQUESTED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type PickTaskStatus = ValueOf<typeof PICK_TASK_STATUS>;
export const PACKAGE_STATUS = {
  DRAFT: 'DRAFT',
  PACKED: 'PACKED',
  SHIPPED: 'SHIPPED',
  CANCELLED: 'CANCELLED',
} as const;
export type PackageStatus = ValueOf<typeof PACKAGE_STATUS>;
export const ALLOCATION_STATUS = {
  RELEASED: 'RELEASED',
} as const;
export type AllocationStatus = ValueOf<typeof ALLOCATION_STATUS>;
export const RESERVATION_STATUS = {
  ACTIVE: 'ACTIVE',
  RELEASED: 'RELEASED',
  EXPIRED: 'EXPIRED',
} as const;
export type ReservationStatus = ValueOf<typeof RESERVATION_STATUS>;
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  [ORDER_STATUS.DRAFT]: 'Nháp',
  [ORDER_STATUS.ALLOCATED]: 'Đã phân bổ',
  [ORDER_STATUS.SHORTAGE]: 'Thiếu hàng',
  [ORDER_STATUS.RESERVED]: 'Đã giữ hàng',
  [ORDER_STATUS.PICKING]: 'Đang soạn',
  [ORDER_STATUS.STAGED]: 'Đã soạn',
  [ORDER_STATUS.PACKING]: 'Đang đóng gói',
  [ORDER_STATUS.PACKED]: 'Đã đóng gói',
  [ORDER_STATUS.PARTIALLY_SHIPPED]: 'Đã xuất một phần',
  [ORDER_STATUS.SHIPPED]: 'Đã xuất',
  [ORDER_STATUS.CANCELLED]: 'Đã hủy',
};
export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  [RECEIPT_STATUS.DRAFT]: 'Bản nháp',
  [RECEIPT_STATUS.CONFIRMED]: 'Hoàn thành',
  [RECEIPT_STATUS.CANCELLED]: 'Đã huỷ',
};
export const RECORD_STATUS_LABELS: Record<RecordStatus, string> = {
  [RECORD_STATUS.ACTIVE]: 'Hoạt động',
  [RECORD_STATUS.INACTIVE]: 'Vô hiệu',
};
export const SKU_STATUS_LABELS: Record<SkuStatus, string> = {
  [SKU_STATUS.DRAFT]: 'Bản nháp',
  ...RECORD_STATUS_LABELS,
};
export const STATUS_LABEL = {
  DRAFT: 'Bản nháp',
  RECEIVING: 'Đang nhận',
  AWAITING_CONFIRMATION: 'Chờ xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã huỷ',
  AWAITING_PUTAWAY: 'Chờ cất hàng',
  PUTTING_AWAY: 'Đang cất hàng',
  PUTAWAY_COMPLETED: 'Đã cất hàng',
  AWAITING_TRANSFER: 'Chờ điều chuyển',
  TRANSFERRING: 'Đang điều chuyển',
  TRANSFER_COMPLETED: 'Đã điều chuyển',
  PENDING: 'Chờ xử lý',
  PICKING: 'Đang lấy hàng',
  PACKING: 'Đang đóng gói',
  SHIPPED: 'Đã xuất kho',
  NORMAL: 'Bình thường',
  LOW_STOCK: 'Tồn thấp',
  OUT_OF_STOCK: 'Hết hàng',
  HIGH_STOCK: 'Tồn cao',
  VALID: 'Còn hạn',
  NEAR_EXPIRY: 'Sắp hết hạn',
  EXPIRED: 'Đã hết hạn',
  ACTIVE: 'Hoạt động',
  FULL: 'Đầy',
  LOCKED: 'Khoá',
  INACTIVE: 'Vô hiệu',
  INBOUND: 'Nhập kho',
  OUTBOUND: 'Xuất kho',
  TRANSFER: 'Chuyển vị trí',
  ADJUSTMENT: 'Điều chỉnh',
} as const;
export const STATUS_BADGE_TONES: Record<string, string> = {
  [STATUS_LABEL.DRAFT]: 'bg-[#F2F3F2] text-[#5F6D65]',
  [STATUS_LABEL.RECEIVING]: 'bg-[#E4EFFF] text-[#2563A8]',
  [STATUS_LABEL.AWAITING_CONFIRMATION]: 'bg-[#FFF0D4] text-[#B9632C]',
  [STATUS_LABEL.COMPLETED]: 'bg-[#E0F4E8] text-[#177143]',
  [STATUS_LABEL.CANCELLED]: 'bg-[#FCE8E6] text-[#B44337]',
  [STATUS_LABEL.AWAITING_PUTAWAY]: 'bg-[#FFF0D4] text-[#B9632C]',
  [STATUS_LABEL.PUTTING_AWAY]: 'bg-[#E4EFFF] text-[#2563A8]',
  [STATUS_LABEL.PUTAWAY_COMPLETED]: 'bg-[#E0F4E8] text-[#177143]',
  [STATUS_LABEL.AWAITING_TRANSFER]: 'bg-[#FFF0D4] text-[#B9632C]',
  [STATUS_LABEL.TRANSFERRING]: 'bg-[#E4EFFF] text-[#2563A8]',
  [STATUS_LABEL.TRANSFER_COMPLETED]: 'bg-[#E0F4E8] text-[#177143]',
  [STATUS_LABEL.PENDING]: 'bg-[#FFF0D4] text-[#B9632C]',
  [STATUS_LABEL.PICKING]: 'bg-[#E4EFFF] text-[#2563A8]',
  [STATUS_LABEL.PACKING]: 'bg-[#F0E9FF] text-[#7354A8]',
  [STATUS_LABEL.SHIPPED]: 'bg-[#E0F4E8] text-[#177143]',
  [STATUS_LABEL.NORMAL]: 'bg-[#E0F4E8] text-[#177143]',
  [STATUS_LABEL.LOW_STOCK]: 'bg-[#FFF0D4] text-[#B9632C]',
  [STATUS_LABEL.OUT_OF_STOCK]: 'bg-[#FCE8E6] text-[#B44337]',
  [STATUS_LABEL.HIGH_STOCK]: 'bg-[#E4EFFF] text-[#2563A8]',
  [STATUS_LABEL.VALID]: 'bg-[#E0F4E8] text-[#177143]',
  [STATUS_LABEL.NEAR_EXPIRY]: 'bg-[#FFF0D4] text-[#B9632C]',
  [STATUS_LABEL.EXPIRED]: 'bg-[#FCE8E6] text-[#B44337]',
  [STATUS_LABEL.ACTIVE]: 'bg-[#E0F4E8] text-[#177143]',
  [STATUS_LABEL.FULL]: 'bg-[#FFF0D4] text-[#B9632C]',
  [STATUS_LABEL.LOCKED]: 'bg-[#FCE8E6] text-[#B44337]',
  [STATUS_LABEL.INACTIVE]: 'bg-[#F2F3F2] text-[#5F6D65]',
  [STATUS_LABEL.INBOUND]: 'bg-[#E0F4E8] text-[#177143]',
  [STATUS_LABEL.OUTBOUND]: 'bg-[#FCE8E6] text-[#B44337]',
  [STATUS_LABEL.TRANSFER]: 'bg-[#E4EFFF] text-[#2563A8]',
  [STATUS_LABEL.ADJUSTMENT]: 'bg-[#F0E9FF] text-[#7354A8]',
};
export const TASK_STATUS = {
  ALL: 'Tất cả',
  PENDING: 'Cần xử lý',
  IN_PROGRESS: 'Đang làm',
  COMPLETED: 'Hoàn thành',
} as const;
export const EXPIRY_STATUS = {
  VALID: 'Còn hạn',
  NEAR: 'Sắp hết hạn',
  EXPIRED: 'Đã hết hạn',
  UNTRACKED: 'Không theo dõi',
} as const;
export type ExpiryStatus = ValueOf<typeof EXPIRY_STATUS>;
export const INVENTORY_STATUS = {
  NORMAL: 'Bình thường',
  LOW: 'Tồn thấp',
  OUT_OF_STOCK: STATUS_LABEL.OUT_OF_STOCK,
  HIGH: 'Tồn cao',
} as const;
export const EXPIRY_WARNING = { EXPIRED: 'expired', NEAR: 'near' } as const;
export type ExpiryWarning = ValueOf<typeof EXPIRY_WARNING>;
export const ACTION_OUTCOME = {
  SAVED: 'saved',
  REJECTED: 'rejected',
  UNKNOWN: 'unknown',
  BLOCKED: 'blocked',
} as const;
export type ActionOutcome = ValueOf<typeof ACTION_OUTCOME>;
export const RECEIPT_ACTION = { CONFIRM: 'confirm', CANCEL: 'cancel' } as const;
export type ReceiptAction = ValueOf<typeof RECEIPT_ACTION>;

export const ORDER_STATUS_GROUPS: Record<
  'ALLOCATION_EDITABLE' | 'SHORTAGE_EDITABLE' | 'ALLOCATABLE' | 'PACKABLE',
  readonly OrderStatus[]
> = {
  ALLOCATION_EDITABLE: [
    ORDER_STATUS.DRAFT,
    ORDER_STATUS.ALLOCATED,
    ORDER_STATUS.SHORTAGE,
    ORDER_STATUS.RESERVED,
  ],
  SHORTAGE_EDITABLE: [
    ORDER_STATUS.ALLOCATED,
    ORDER_STATUS.SHORTAGE,
    ORDER_STATUS.RESERVED,
    ORDER_STATUS.PICKING,
  ],
  ALLOCATABLE: [ORDER_STATUS.DRAFT, ORDER_STATUS.ALLOCATED, ORDER_STATUS.SHORTAGE],
  PACKABLE: [ORDER_STATUS.STAGED, ORDER_STATUS.PACKING],
};

export const INBOUND_STATUS_FILTERS = [
  { label: 'Tất cả trạng thái', value: FILTER_VALUE.ALL_STATUSES },
  { label: STATUS_LABEL.DRAFT, value: RECEIPT_STATUS.DRAFT },
  { label: 'Đã xác nhận', value: RECEIPT_STATUS.CONFIRMED },
  { label: 'Đã hủy', value: RECEIPT_STATUS.CANCELLED },
] as const;
export const MOVEMENT_STATUS = {
  REQUESTED: 'REQUESTED',
  IN_PROGRESS: 'IN_PROGRESS',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
} as const;
export const ACCOUNT_STATUS = { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE', LOCKED: 'LOCKED' } as const;
export const MOVEMENT_STATUS_LABELS: Record<string, string> = {
  REQUESTED: 'Chờ thực hiện',
  IN_PROGRESS: 'Đang thực hiện',
  CONFIRMED: 'Đã hoàn tất',
  CANCELLED: 'Đã hủy',
};
