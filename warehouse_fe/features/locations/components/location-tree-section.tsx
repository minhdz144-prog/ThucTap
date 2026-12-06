'use client';
import { FILTER_LABEL, LOCATION_TYPE, PERMISSION, LOCATION_TYPE_LABELS } from '@/constants';
import { LocationTypeIcon } from '@/components/common/location-type-icon';
import type { LocationType } from '@/constants';
import { IconButton, Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { PrimaryButton } from '@/components/ui/primary-button';
import { FilterBar } from '@/components/common/filter-bar';
import type { useWarehouseLocationPage } from '../hooks/use-warehouse-location-page';
import { useLocationExplorer } from '../hooks/use-location-explorer';
import { LocationDetailPanel } from './location-detail-panel';
import { ChevronDown, ChevronRight, Plus, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRef, useState } from 'react';
import { useLocationStock } from '../hooks/use-location-stock';
import { useLocationNavigation } from '../hooks/use-location-navigation';
import { LocationBoard } from './location-board';
import { binState, BIN_STATE_LABELS } from '../utils/location-stock';
import { getWmsErrorMessage } from '@/lib/api-error';

export function LocationTreeSection({
  state,
}: {
  state: ReturnType<typeof useWarehouseLocationPage>;
}) {
  const stock = useLocationStock(state.selectedWarehouse?.id);
  const navigation = useLocationNavigation(state.selectedWarehouse?.id);
  const [view, setView] = useState<'tree' | 'board'>('tree');
  const explorer = useLocationExplorer(
    state.tree,
    state.selectedWarehouse?.id,
    state.rows,
    `${state.query}:${state.typeFilter}`,
    state.details ? undefined : navigation.selectedId
  );
  const detailRef = useRef<HTMLDivElement>(null);
  const selectLocation = (id: number) => {
    explorer.select(id);
    if (!state.details) navigation.select(id);
    window.requestAnimationFrame(() => {
      const mobile = window.matchMedia('(max-width: 767px)').matches;
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: mobile ? 'start' : 'nearest',
      });
    });
  };
  if (!state.selectedWarehouse) return null;
  return (
    <>
      <FilterBar
        query={state.query}
        onQueryChange={(value) => {
          state.setQuery(value);
          if (!state.details) navigation.clear();
        }}
        placeholder="Tìm mã, đường dẫn hoặc mục đích…"
        resultCount={state.total}
        selects={[
          {
            label: 'Cấp vị trí',
            value: state.typeFilter,
            onChange: (value) => {
              state.setTypeFilter(value);
              if (!state.details) navigation.clear();
            },
            options: [
              { value: FILTER_LABEL.ALL_LEVELS, label: FILTER_LABEL.ALL_LEVELS },
              ...Object.entries(LOCATION_TYPE_LABELS).map(([value, label]) => ({ value, label })),
            ],
          },
        ]}
      />
      <section
        className="@container min-w-0 overflow-hidden rounded-lg border border-border bg-white shadow-sm"
        aria-label="Cây vị trí"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
          <div className="min-w-0">
            <h2 className="break-words text-sm font-semibold">
              Vị trí · {state.selectedWarehouse.name}
            </h2>
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              {Object.entries(LOCATION_TYPE_LABELS).map(([type, label]) => (
                <span key={type} className="inline-flex items-center gap-1">
                  <LocationTypeIcon type={type as LocationType} className="size-3.5" />
                  {label}:{' '}
                  <strong className="text-foreground">
                    {explorer.locations.filter((location) => location.locationType === type).length}
                  </strong>
                </span>
              ))}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {!state.readOnly && state.can(PERMISSION.LOCATION.CREATE) && (
              <PrimaryButton onClick={() => void state.openLocation()}>
                <Plus aria-hidden className="size-4" /> Thêm khu
              </PrimaryButton>
            )}
            <IconButton
              aria-label="Tải lại cây vị trí"
              onClick={() => {
                void state.refresh();
                if (stock.allowed) void stock.refetch();
              }}
            >
              <RefreshCw aria-hidden className="size-4" />
            </IconButton>
          </div>
        </header>
        <div className="flex flex-wrap items-center gap-2 border-b p-2 text-xs">
          <Button
            variant={view === 'tree' ? 'outline' : 'plain'}
            onClick={() => setView('tree')}
            aria-pressed={view === 'tree'}
          >
            Cây vị trí
          </Button>
          <Button
            variant={view === 'board' ? 'outline' : 'plain'}
            onClick={() => setView('board')}
            aria-pressed={view === 'board'}
          >
            Sơ đồ ô kệ
          </Button>
          {stock.allowed && (
            <span role="status">
              {stock.isPending
                ? 'Đang tải trạng thái tồn…'
                : stock.error
                  ? getWmsErrorMessage(stock.error)
                  : 'Màu ô theo tồn kho; không cộng số lượng khác đơn vị.'}
            </span>
          )}
          {stock.error && (
            <Button variant="link" onClick={() => void stock.refetch()}>
              Tải lại tồn
            </Button>
          )}
        </div>
        {state.treeLoading ? (
          <p className="p-4 text-sm text-muted-foreground" role="status">
            Đang tải cây vị trí…
          </p>
        ) : state.rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Kho này chưa có vị trí phù hợp.</p>
        ) : (
          <div className="grid min-w-0 @min-[42rem]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
            <div className="min-w-0 border-b border-border @min-[42rem]:border-b-0 @min-[42rem]:border-r">
              {view === 'board' ? (
                <LocationBoard
                  root={state.tree}
                  selectedId={explorer.selected?.id}
                  summaries={stock.summaries}
                  onSelect={selectLocation}
                />
              ) : (
                <nav
                  aria-label="Các cấp vị trí trong kho"
                  tabIndex={0}
                  className="max-h-[var(--wms-table-max-height)] min-w-0 overflow-y-auto overscroll-contain p-2"
                >
                  <ul className="space-y-0.5">
                    {state.rows.map(({ location, depth, hasChildren }) => (
                      <li
                        key={location.id}
                        className={cn(
                          'flex min-w-0 items-center rounded-md',
                          explorer.selected?.id === location.id
                            ? 'bg-primary/10 text-primary'
                            : 'hover:bg-muted/50'
                        )}
                        style={{ paddingLeft: depth * 12 }}
                      >
                        {hasChildren ? (
                          <IconButton
                            aria-label={`${state.collapsed.has(location.id) ? 'Mở' : 'Thu'} ${location.code}`}
                            aria-expanded={!state.collapsed.has(location.id)}
                            onClick={() => state.toggleCollapsed(location.id)}
                            className="size-8 shrink-0 sm:size-8 lg:size-8"
                          >
                            {state.collapsed.has(location.id) ? (
                              <ChevronRight aria-hidden className="size-3.5" />
                            ) : (
                              <ChevronDown aria-hidden className="size-3.5" />
                            )}
                          </IconButton>
                        ) : (
                          <span className="w-8 shrink-0" />
                        )}
                        <LocationTypeIcon
                          type={location.locationType}
                          className="mr-2 text-primary"
                        />
                        <Button
                          variant="plain"
                          aria-label={`Xem vị trí ${location.code}`}
                          aria-current={
                            explorer.selected?.id === location.id ? 'location' : undefined
                          }
                          onClick={() => selectLocation(location.id)}
                          className="flex min-w-0 flex-1 flex-col items-start gap-0.5 py-2 pr-2 text-left"
                        >
                          <span className="break-all font-mono text-xs font-semibold">
                            {location.code}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {LOCATION_TYPE_LABELS[location.locationType]}
                            {location.locationType === LOCATION_TYPE.BIN
                              ? ` · ${BIN_STATE_LABELS[binState(location, stock.summaries)]}`
                              : ''}
                          </span>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
            </div>
            <div
              ref={detailRef}
              tabIndex={-1}
              className="min-w-0 scroll-mt-2 focus-visible:outline-2 focus-visible:outline-primary"
            >
              {explorer.selected && (
                <LocationDetailPanel
                  key={explorer.selected.id}
                  location={explorer.selected}
                  ancestors={explorer.ancestors}
                  onSelect={selectLocation}
                  state={state}
                  summaries={stock.summaries}
                />
              )}
            </div>
          </div>
        )}
        {view === 'tree' && (
          <Pagination
            total={state.total}
            page={state.page}
            pageSize={state.pageSize}
            onPageChange={state.setPage}
            onPageSizeChange={state.setPageSize}
          />
        )}
      </section>
    </>
  );
}
