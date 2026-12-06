'use client';
import { useCsvExport } from '@/hooks/use-csv-export';
import { Button } from '@/components/ui/button';

export function CsvExportButton({
  endpoint,
  filters,
  disabled = false,
}: {
  endpoint: string;
  filters: Record<string, unknown>;
  disabled?: boolean;
}) {
  const { busy, download } = useCsvExport(endpoint, filters);
  return (
    <Button variant="outline" disabled={disabled || busy} onClick={() => void download()}>
      {busy ? 'Đang xuất…' : 'Xuất CSV'}
    </Button>
  );
}
