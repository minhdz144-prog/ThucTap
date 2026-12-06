import { STATUS_LABEL } from '@/constants';

import type { WorkflowRow } from '@/features/warehouse-workflows/types/warehouse-workflow.types';

export const PUTAWAY_ROWS: WorkflowRow[] = [
  {
    code: 'PA-261005-001',
    sku: 'NS-TL-001',
    product: 'Thanh long ruột đỏ',
    lot: 'LO-TL-041026',
    from: 'RECV-01',
    to: 'A01-R01-B03',
    quantity: '180 kg',
    createdAt: '05/10/2026 08:30',
    status: STATUS_LABEL.AWAITING_PUTAWAY,
  },
  {
    code: 'PA-261005-002',
    sku: 'NS-CN-002',
    product: 'Cải ngọt VietGAP',
    lot: 'LO-CN-051026',
    from: 'RECV-02',
    to: 'A01-R02-B03',
    quantity: '420 kg',
    createdAt: '05/10/2026 08:45',
    status: STATUS_LABEL.PUTTING_AWAY,
  },
  {
    code: 'PA-261004-014',
    sku: 'NS-GAO-003',
    product: 'Gạo ST25 túi 5 kg',
    lot: 'LO-GAO-260910',
    from: 'RECV-03',
    to: 'C03-R01-B02',
    quantity: '300 bao',
    createdAt: '04/10/2026 16:12',
    status: STATUS_LABEL.PUTAWAY_COMPLETED,
  },
];
export const TRANSFER_ROWS: WorkflowRow[] = [
  {
    code: 'TR-261005-001',
    sku: 'NS-XC-004',
    product: 'Xoài cát Hòa Lộc',
    lot: 'LO-XC-041026',
    from: 'QC-01',
    to: 'A01-R03-B01',
    quantity: '80 kg',
    createdAt: '05/10/2026 09:10',
    status: STATUS_LABEL.AWAITING_TRANSFER,
  },
  {
    code: 'TR-261005-002',
    sku: 'NS-CF-006',
    product: 'Cà phê Arabica rang hạt',
    lot: 'LO-CF-260915',
    from: 'C03-R02-B04',
    to: 'C03-R02-B05',
    quantity: '25 bao',
    createdAt: '05/10/2026 08:55',
    status: STATUS_LABEL.TRANSFERRING,
  },
  {
    code: 'TR-261004-009',
    sku: 'NS-KL-008',
    product: 'Khoai lang mật',
    lot: 'LO-KL-031026',
    from: 'RECV-01',
    to: 'B02-R01-B02',
    quantity: '48 sọt',
    createdAt: '04/10/2026 15:20',
    status: STATUS_LABEL.TRANSFER_COMPLETED,
  },
];
