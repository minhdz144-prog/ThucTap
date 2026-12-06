import { REPORT_ENDPOINTS } from '@/constants';

import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type {
  ReportQuery,
  LedgerQuery,
  InventoryReport,
  LedgerReport,
} from '../types/report.types';
export const reportService = {
  async inventory(query: ReportQuery) {
    return (
      await apiClient.get<ApiResponse<InventoryReport>>(REPORT_ENDPOINTS.INVENTORY, { ...query })
    ).data;
  },
  async ledger(query: LedgerQuery) {
    return (await apiClient.get<ApiResponse<LedgerReport>>(REPORT_ENDPOINTS.LEDGER, { ...query }))
      .data;
  },
};
