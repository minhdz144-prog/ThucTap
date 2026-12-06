'use client';
import { useInventoryRelocation } from '../hooks/use-inventory-relocation';
import { ArrowRightLeft } from 'lucide-react';
import { PERMISSION, WORKFLOW_KIND } from '@/constants';
import { IconButton } from '@/components/ui/button';
import { MovementDocumentEditor } from '@/features/warehouse-workflows/components/movement-document-editor';
import { MovementDocumentDetail } from '@/features/warehouse-workflows/components/movement-document-detail';
import type { InventoryBalance } from '../types/inventory.types';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';

/** Reuse the movement workflow; a saved request does not yet move physical stock. */
export function InventoryRelocationButton({
  balance,
  locations,
  onMoved,
}: {
  balance: InventoryBalance;
  locations: WarehouseLocation[];
  onMoved: () => void;
}) {
  const {
    can,
    loading,
    open,
    setOpen,
    savedId,
    setSavedId,
    warehouseId,
    target,
    enabled,
    openTransfer,
  } = useInventoryRelocation(balance, locations);
  if (!can(PERMISSION.TRANSFER.CREATE)) return null;
  return (
    <>
      <IconButton
        tone="info"
        aria-label="Chuyển hàng sang ô phù hợp"
        title={
          enabled ? 'Tạo phiếu chuyển ô / chuyển kho' : 'Chọn đúng kho và tồn khả dụng để chuyển'
        }
        disabled={!enabled || loading}
        onClick={openTransfer}
      >
        <ArrowRightLeft className="size-4" />
      </IconButton>
      {open && (
        <MovementDocumentEditor
          kind={WORKFLOW_KIND.TRANSFER}
          warehouseId={warehouseId}
          initialLines={[
            {
              key: 1,
              skuId: String(balance.skuId),
              fromLocationId: String(balance.locationId),
              toLocationId: target ? String(target.id) : '',
              quantity: String(balance.qtyAvailable),
              lotId: balance.lotId ? String(balance.lotId) : '',
              lotNo: balance.lot?.lotNo ?? '',
              uomId: '',
            },
          ]}
          onClose={() => setOpen(false)}
          onCreated={(document) => setSavedId(document.id)}
          onSaved={() => setOpen(false)}
        />
      )}
      {savedId && (
        <MovementDocumentDetail
          kind={WORKFLOW_KIND.TRANSFER}
          id={savedId}
          warehouseId={warehouseId}
          onClose={() => setSavedId(null)}
          onSaved={onMoved}
        />
      )}
    </>
  );
}
