'use client';
import { useState } from 'react';
import { readCsvExport } from '@/lib/csv-export.service';
import { getWmsErrorMessage } from '@/lib/api-error';
import { showToastMessage } from '@/lib/toast-message';
export function useCsvExport(endpoint: string, filters: Record<string, unknown>) {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const { data } = await readCsvExport(endpoint, filters);
      const url = URL.createObjectURL(
        new Blob([data.content], { type: 'text/csv;charset=utf-8;' })
      );
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = data.fileName;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToastMessage('success', `Đã xuất ${data.total} dòng theo bộ lọc hiện tại.`);
    } catch (error) {
      showToastMessage('error', getWmsErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return { busy, download };
}
