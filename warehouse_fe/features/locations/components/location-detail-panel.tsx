'use client';
import {
  LOCATION_TYPE,
  LOCATION_TYPE_LABELS,
  LOCATION_PURPOSE_LABELS,
  PERMISSION,
  WAREHOUSE_EDITOR_KIND,
} from '@/constants';
import { Button, IconButton } from '@/components/ui/button';
import { LocationTypeIcon } from '@/components/common/location-type-icon';
import { LocationPath } from '@/components/common/location-path';
import type { useWarehouseLocationPage } from '../hooks/use-warehouse-location-page';
import type { WarehouseLocation } from '../types/warehouse-location.types';
import { LocationStockPanel } from './location-stock-panel';
import type { LocationStockSummary } from '../services/location-stock.service';
import { binState, BIN_STATE_LABELS, BIN_STATE_CLASSES } from '../utils/location-stock';
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';

export function LocationDetailPanel({
  location,
  ancestors,
  onSelect,
  state,
  summaries,
}: {
  location: WarehouseLocation;
  ancestors: WarehouseLocation[];
  onSelect: (id: number) => void;
  state: ReturnType<typeof useWarehouseLocationPage>;
  summaries?: LocationStockSummary[];
}) {
  const children = location.children ?? [];
  const isBin = location.locationType === LOCATION_TYPE.BIN;
  const facts = [
    { label: 'Mục đích', value: LOCATION_PURPOSE_LABELS[location.purpose] },
    { label: 'Trạng thái', value: location.isActive ? 'Đang sử dụng' : 'Ngừng sử dụng' },
    {
      label: 'Tải trọng tối đa',
      value: location.maxWeight === null ? 'Chưa cấu hình' : `${location.maxWeight} kg`,
    },
    {
      label: 'Thể tích tối đa',
      value: location.maxVolume === null ? 'Chưa cấu hình' : `${location.maxVolume} m³`,
    },
    ...(isBin
      ? [
          { label: 'Soạn hàng', value: location.isPickable ? 'Cho phép' : 'Không cho phép' },
          {
            label: 'Cất hàng',
            value: location.canPutaway === false ? 'Không cho phép' : 'Cho phép',
          },
          { label: 'Lưu trữ', value: location.canStore === false ? 'Không cho phép' : 'Cho phép' },
        ]
      : [{ label: 'Vị trí con trực tiếp', value: String(children.length) }]),
  ];
  const factsContent = (
    <dl className="grid min-w-0 gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
      {facts.map(({ label, value }) => (
        <div key={label} className="min-w-0 border-b border-border/60 pb-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 break-words font-medium text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <section aria-label={`Chi tiết vị trí ${location.code}`} className="min-w-0">
      <header className="border-b border-border p-3">
        {ancestors.length > 0 && (
          <nav aria-label="Vị trí cha" className="mb-2 flex flex-wrap items-center gap-1 text-xs">
            {ancestors.map((ancestor) => (
              <span key={ancestor.id} className="inline-flex min-w-0 items-center gap-1">
                <Button
                  variant="link"
                  className="min-w-0 break-all font-mono text-xs"
                  onClick={() => onSelect(ancestor.id)}
                >
                  <LocationTypeIcon type={ancestor.locationType} className="size-3" />{' '}
                  {ancestor.code}
                </Button>
                <ChevronRight aria-hidden className="size-3 shrink-0 text-muted-foreground" />
              </span>
            ))}
          </nav>
        )}
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <LocationTypeIcon type={location.locationType} className="text-primary" />
              {LOCATION_TYPE_LABELS[location.locationType]}
            </p>
            <h3 className="break-all font-mono text-base font-semibold text-foreground">
              {location.code}
            </h3>
          </div>
          {!state.readOnly && (
            <div className="flex shrink-0 items-center gap-1">
              {state.can(PERMISSION.LOCATION.UPDATE) && (
                <IconButton
                  aria-label={`Sửa ${location.code}`}
                  onClick={() => void state.openLocation(location)}
                >
                  <Pencil aria-hidden className="size-4" />
                </IconButton>
              )}
              {state.can(PERMISSION.LOCATION.DELETE) && (
                <IconButton
                  tone="danger"
                  aria-label={`Vô hiệu hoá ${location.code}`}
                  onClick={() =>
                    state.setDeletion({ kind: WAREHOUSE_EDITOR_KIND.LOCATION, item: location })
                  }
                >
                  <Trash2 aria-hidden className="size-4" />
                </IconButton>
              )}
            </div>
          )}
        </div>
        <LocationPath path={location.fullPath || location.code} className="mt-2" />
        {isBin && (
          <p className="mt-1 text-xs font-medium">
            {BIN_STATE_LABELS[binState(location, summaries)]}
          </p>
        )}
      </header>
      <div
        className={`min-w-0 p-3 ${isBin ? '' : 'max-h-[var(--wms-table-max-height)] overflow-y-auto overscroll-contain'}`}
        tabIndex={0}
        role="region"
        aria-label={`Thông tin và vị trí con của ${location.code}`}
      >
        {isBin && (
          <LocationStockPanel
            key={`${location.warehouseId}:${location.id}`}
            warehouseId={location.warehouseId}
            locationId={location.id}
            readOnly={
              state.readOnly ||
              summaries?.some((row) => row.locationId === String(location.id) && row.frozen)
            }
          />
        )}
        {isBin ? (
          <details className="mt-3 rounded border border-border p-2">
            <summary className="cursor-pointer text-xs font-medium">
              Cấu hình ô kệ · tải trọng, thể tích và quyền sử dụng
            </summary>
            <div className="mt-2">{factsContent}</div>
          </details>
        ) : (
          factsContent
        )}
        {!isBin && (
          <section className="mt-3" aria-label="Sơ đồ vị trí con">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">
                Vị trí bên trong{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  ({children.length})
                </span>
              </h4>
              {!state.readOnly && state.can(PERMISSION.LOCATION.CREATE) && (
                <Button
                  variant="outline"
                  className="h-8 px-2 text-xs"
                  onClick={() => void state.openLocation(undefined, location)}
                >
                  <Plus aria-hidden className="size-3.5" /> Thêm vị trí con
                </Button>
              )}
            </div>
            {children.length ? (
              <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
                {children.map((child) => (
                  <Button
                    key={child.id}
                    variant="plain"
                    aria-label={`Xem vị trí ${child.code}`}
                    onClick={() => onSelect(child.id)}
                    className={`flex min-w-0 flex-col items-start gap-1 rounded-lg border p-2 text-left hover:border-primary ${child.locationType === LOCATION_TYPE.BIN ? BIN_STATE_CLASSES[binState(child, summaries)] : 'border-border bg-muted/20'}`}
                  >
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <LocationTypeIcon
                        type={child.locationType}
                        className="size-3.5 text-primary"
                      />
                      {LOCATION_TYPE_LABELS[child.locationType]}
                    </span>
                    <span className="break-all font-mono text-xs font-semibold">{child.code}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {LOCATION_PURPOSE_LABELS[child.purpose]}
                    </span>
                  </Button>
                ))}
              </div>
            ) : (
              <p className="rounded-lg bg-muted/30 p-3 text-xs text-muted-foreground">
                Chưa có vị trí con.
              </p>
            )}
          </section>
        )}
      </div>
    </section>
  );
}
