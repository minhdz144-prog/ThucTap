'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';

import { FilterBar } from '@/components/common/filter-bar';
import { StatCards } from '@/components/common/stat-card';
import { PriceTable } from '@/features/suppliers/components/price-table';
import { usePriceListStats } from '@/features/suppliers/hooks/use-suppliers-forms';
import type { SkuSupplier } from '@/features/suppliers/types/supplier.types';

export function PriceList({
  items,
  loading,
  query,
  onQueryChange,
  error,
  onEdit,
  onDeactivate,
  canUpdate,
}: {
  items: SkuSupplier[];
  loading: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  error: string | null;
  onEdit: (price: SkuSupplier) => void;
  onDeactivate: (price: SkuSupplier) => void;
  canUpdate: boolean;
}) {
  const { activeCount, preferredCount } = usePriceListStats(items);

  return (
    <>
      <StatCards
        items={[
          { label: 'Tổng dòng bảng giá', value: String(items.length) },
          { label: 'Đang hoạt động', value: String(activeCount), tone: 'green' },
          { label: 'Nguồn cung ưu tiên', value: String(preferredCount), tone: 'blue' },
        ]}
      />
      <FilterBar
        query={query}
        onQueryChange={onQueryChange}
        placeholder="Tìm SKU, nhà cung cấp hoặc mã SKU phía NCC…"
        resultCount={items.length}
      />
      {error && <WorkflowFeedback error={error} />}
      <PriceTable
        items={items}
        loading={loading}
        canUpdate={canUpdate}
        onEdit={onEdit}
        onDeactivate={onDeactivate}
      />
    </>
  );
}
