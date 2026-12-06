import { apiClient, captureApiScope } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
export interface CsvExportData {
  content: string;
  fileName: string;
  total: number;
}
export function readCsvExport(endpoint: string, filters: Record<string, unknown>) {
  const scope = captureApiScope(endpoint, filters);
  return apiClient.read<ApiResponse<CsvExportData>>(
    endpoint,
    { ...filters, page: undefined, pageSize: undefined, limit: undefined },
    scope
  );
}
