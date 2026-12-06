import { ROLE_LABELS, ROLE_MAP, ROLE_PRIORITY, ROLE_SHORT_LABELS } from '@/constants';
import type { AuthAssignment } from '@/types/auth';

const demoLabels: Record<string, { label: string; short: string; priority: number }> = {
  DEMO_MANAGER: { label: 'Quản lý kho', short: 'Quản lý', priority: 1 },
  DEMO_COUNTER: { label: 'Kiểm kê', short: 'Kiểm kê', priority: 3 },
  DEMO_QC: { label: 'Trả hàng & QC', short: 'Trả & QC', priority: 4 },
  DEMO_INBOUND: { label: 'Nhập & cất hàng', short: 'Nhập & cất', priority: 4 },
  DEMO_OUTBOUND: { label: 'Xử lý đơn xuất', short: 'Đơn xuất', priority: 5 },
  DEMO_PICKER: { label: 'Soạn & đóng gói', short: 'Soạn & gói', priority: 5 },
  DEMO_SHIPPING: { label: 'Bàn giao hàng', short: 'Bàn giao', priority: 5 },
  DEMO_AUDITOR: { label: 'Kiểm toán kho', short: 'Kiểm toán', priority: 6 },
};

/** Display only. Permissions and role management levels remain independent. */
export function sessionRoleDisplay(assignments: AuthAssignment[]) {
  const labels = assignments
    .map(({ role }) => {
      if (demoLabels[role]) return demoLabels[role];
      const mapped = ROLE_MAP[role];
      return mapped
        ? {
            label: ROLE_LABELS[mapped],
            short: ROLE_SHORT_LABELS[mapped],
            priority: ROLE_PRIORITY.indexOf(mapped),
          }
        : { label: `Vai trò: ${role}`, short: role, priority: 99 };
    })
    .sort((a, b) => a.priority - b.priority);
  return labels[0] ?? { label: 'Chưa được gán vai trò', short: 'Chưa gán', priority: 99 };
}
