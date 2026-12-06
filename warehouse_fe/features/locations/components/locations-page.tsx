'use client';

import { useEffect, useRef } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { identifierText } from '@/lib/numeric-contract';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import {
  PERMISSION,
  WAREHOUSE_EDITOR_KIND,
  LOCATION_TYPE_LABELS,
  LOCATION_PURPOSE_LABELS,
} from '@/constants';
import { PageHeading } from '@/components/common/page-header';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useWmsSession } from '@/features/auth/context/session-context';
import { WarehouseLocationDialogs } from './warehouse-location-dialogs';
import { WarehouseDetailsDialog } from './warehouse-details-dialog';
import { WarehouseTable } from './warehouse-table';
import { LocationTreeSection } from './location-tree-section';
import { useWarehouseLocationPage } from '@/features/locations/hooks/use-warehouse-location-page';
import { Pencil, Plus, Trash2 } from 'lucide-react';

export function LocationsPage() {
  const { workingWarehouse, warehouses, setWorkingWarehouse } = useWmsSession();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const source = params.toString();
  const applied = useRef<string | null>(null);
  useEffect(() => {
    if (applied.current === source) {
      // A manual warehouse change must also discard the old location link.
      if (params.get('wh') && params.get('wh') !== workingWarehouse.id) {
        const next = new URLSearchParams(params);
        next.delete('loc');
        if (workingWarehouse.id) next.set('wh', workingWarehouse.id);
        else next.delete('wh');
        router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
      }
      return;
    }
    const wh = params.get('wh');
    if (!wh) {
      applied.current = source;
      return;
    }
    try {
      identifierText(wh);
    } catch {
      applied.current = source;
      return;
    }
    const allowed = warehouses.find((item) => item.id === wh);
    if (!allowed) return;
    applied.current = source;
    if (workingWarehouse.key !== allowed.key) setWorkingWarehouse(allowed.key);
  }, [
    source,
    params,
    warehouses,
    workingWarehouse.key,
    workingWarehouse.id,
    setWorkingWarehouse,
    router,
    pathname,
  ]);
  return <WarehouseLocationPage key={workingWarehouse.key} />;
}

function WarehouseLocationPage() {
  const state = useWarehouseLocationPage();
  const warehouse = state.selectedWarehouse;
  return (
    <>
      <PageHeading
        eyebrow="Sơ đồ kho"
        title="Kho & vị trí ô kệ"
        description={
          state.showWarehouseList
            ? 'Chọn Xem hoặc Sửa để mở thông tin kho và cây vị trí.'
            : 'Quản lý cây kho theo thứ tự Khu → Dãy → Kệ → Ô kệ.'
        }
        action={
          state.can(PERMISSION.WAREHOUSE.CREATE) && (
            <PrimaryButton onClick={() => state.openWarehouse()}>
              <Plus className="size-4" /> Thêm kho
            </PrimaryButton>
          )
        }
      />
      {state.error && !state.editor && !state.deletion && !state.details && (
        <WorkflowFeedback error={state.error} />
      )}
      {state.showWarehouseList ? (
        <WarehouseTable state={state} />
      ) : (
        <>
          {state.loading ? (
            <Card as="p" role="status" className="p-4 text-center text-sm text-[#77827B]">
              Đang tải kho…
            </Card>
          ) : warehouse ? (
            <>
              <Card as="section" className="mb-3 flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <h2 className="font-semibold text-[#26332B]">
                    {warehouse.code} · {warehouse.name}
                  </h2>
                  {warehouse.address && (
                    <p className="mt-1 text-xs text-[#77827B]">{warehouse.address}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {state.can(PERMISSION.WAREHOUSE.UPDATE) && (
                    <IconButton
                      aria-label={`Sửa kho ${warehouse.name}`}
                      title="Sửa kho"
                      onClick={() => state.openWarehouse(warehouse)}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                    </IconButton>
                  )}
                  {state.can(PERMISSION.WAREHOUSE.DELETE) && (
                    <IconButton
                      tone="danger"
                      aria-label={`Xóa kho ${warehouse.name}`}
                      title="Xóa kho"
                      onClick={() =>
                        state.setDeletion({
                          kind: WAREHOUSE_EDITOR_KIND.WAREHOUSE,
                          item: warehouse,
                        })
                      }
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </IconButton>
                  )}
                </div>
              </Card>
              {state.can(PERMISSION.LOCATION.READ) && <LocationTreeSection state={state} />}
            </>
          ) : (
            <Card as="p" className="p-4 text-center text-sm text-[#77827B]">
              Chưa có kho phù hợp với quyền truy cập của bạn.
            </Card>
          )}
        </>
      )}
      <WarehouseDetailsDialog state={state} />
      <WarehouseLocationDialogs
        state={state}
        typeLabel={LOCATION_TYPE_LABELS}
        purposeLabel={LOCATION_PURPOSE_LABELS}
      />
    </>
  );
}
