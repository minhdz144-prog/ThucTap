'use client';
import { useLocationBoard } from '../hooks/use-location-board';
import { LocationTypeIcon } from '@/components/common/location-type-icon';
import { LOCATION_TYPE } from '@/constants';
import type { WarehouseLocation } from '../types/warehouse-location.types';
import type { LocationStockSummary } from '../services/location-stock.service';
import { binState, BIN_STATE_CLASSES, BIN_STATE_LABELS } from '../utils/location-stock';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
export function LocationBoard({
  root,
  selectedId,
  summaries,
  onSelect,
}: {
  root: WarehouseLocation[];
  selectedId?: number;
  summaries?: LocationStockSummary[];
  onSelect: (id: number) => void;
}) {
  const { filter, setFilter, setPage, pageSize, setPageSize, bins, rows, safePage } =
    useLocationBoard({ root, summaries });

  return (
    <section className="min-w-0" aria-label="Sơ đồ trạng thái ô kệ">
      <label className="flex flex-wrap items-center gap-2 p-2 text-xs">
        Trạng thái ô
        <select
          aria-label="Lọc sơ đồ ô"
          className="max-w-full rounded border p-1.5"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as typeof filter);
            setPage(1);
          }}
        >
          <option value="all">Tất cả ({bins.length})</option>
          {Object.entries(BIN_STATE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label} ({bins.filter((row) => binState(row, summaries) === value).length})
            </option>
          ))}
        </select>
      </label>
      <div className="grid max-h-[var(--wms-table-max-height)] min-w-0 grid-cols-2 gap-2 overflow-y-auto p-2">
        {rows.slice((safePage - 1) * pageSize, safePage * pageSize).map((bin) => {
          const state = binState(bin, summaries);
          return (
            <Button
              aria-label={`Xem ô ${bin.code} · ${BIN_STATE_LABELS[state]}`}
              key={bin.id}
              variant="plain"
              aria-current={bin.id === selectedId ? 'location' : undefined}
              onClick={() => onSelect(bin.id)}
              className={`flex min-w-0 flex-col items-start gap-1 rounded-lg border p-2 text-left ${BIN_STATE_CLASSES[state]} ${bin.id === selectedId ? 'ring-2 ring-primary' : ''}`}
            >
              <span className="flex items-center gap-1.5 break-all font-mono text-xs font-semibold">
                <LocationTypeIcon type={LOCATION_TYPE.BIN} />
                {bin.code}
              </span>
              <span className="text-[11px]">{BIN_STATE_LABELS[state]}</span>
              <span className="break-all text-[10px]">{bin.fullPath}</span>
            </Button>
          );
        })}
        {!rows.length && <p className="col-span-2 p-3 text-xs">Không có ô phù hợp.</p>}
      </div>
      <Pagination
        total={rows.length}
        page={safePage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(value) => {
          setPageSize(value);
          setPage(1);
        }}
      />
    </section>
  );
}
