import { TASK_STATUS, PERMISSION, ROUTES } from '@/constants';

import { ClipboardCheck, PackageCheck, Replace } from 'lucide-react';

export const DASHBOARD_TASKS = [
  {
    kind: 'GR',
    code: 'GRN-260930-08',
    title: 'Xác nhận lô chuối nhập kho',
    detail: '240 thùng · HSD 04/10/2026 · 4 phút trước',
    status: TASK_STATUS.PENDING,
    icon: ClipboardCheck,
    tone: 'bg-[#E7F4ED] text-[#21744F]',
    route: ROUTES.INBOUND,
    permission: PERMISSION.INBOUND.RECEIVE,
  },
  {
    kind: 'SO',
    code: 'SO-260930-02',
    title: 'Lấy lô xoài theo FEFO',
    detail: 'LO-XC-280926 · 200 kg · HSD 05/10/2026',
    status: TASK_STATUS.IN_PROGRESS,
    icon: PackageCheck,
    tone: 'bg-[#E4EFFF] text-[#2563A8]',
    route: ROUTES.OUTBOUND,
    permission: PERMISSION.OUTBOUND.ALLOCATE,
  },
  {
    kind: 'TR',
    code: 'TRF-260930-12',
    title: 'Cách ly lô bơ hết hạn',
    detail: 'A01-R03-B02 → QC-01 · 28 thùng',
    status: TASK_STATUS.PENDING,
    icon: Replace,
    tone: 'bg-[#FFF0D4] text-[#B9632C]',
    route: ROUTES.INVENTORY,
    permission: PERMISSION.STOCK.ADJUST,
  },
];
