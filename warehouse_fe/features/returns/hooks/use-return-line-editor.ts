'use client';
import { useId } from 'react';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import type { ReturnLineDraft, ReturnDisposition } from '../types/return.types';
import { normalizeReturnLine, returnLineView } from '../utils/return-line-view';

export function useReturnLineEditor(props: {
  value: ReturnLineDraft;
  max: string;
  locations: WarehouseLocation[];
  warehouseId: number;
  locationsLoading?: boolean;
  locationsError?: string;
  qc?: boolean;
  destruction?: boolean;
  onChange: (value: ReturnLineDraft) => void;
}) {
  const descriptionId = useId(),
    destinationId = useId();
  const view = returnLineView(
    props.value,
    props.max,
    props.locations,
    props.warehouseId,
    Boolean(props.locationsLoading),
    props.locationsError,
    Boolean(props.qc),
    Boolean(props.destruction)
  );
  const change = (patch: Partial<ReturnLineDraft>) => {
    const value = { ...props.value, ...patch };
    props.onChange(
      props.destruction || props.locationsLoading || props.locationsError
        ? value
        : normalizeReturnLine(value, props.locations, props.warehouseId)
    );
  };
  return {
    ...view,
    descriptionId,
    destinationId,
    changeQuantity: (quantity: string) => change({ quantity }),
    changeDisposition: (disposition: string) =>
      change({ disposition: disposition as ReturnDisposition, locationId: '' }),
    changeLocation: (locationId: string) => change({ locationId }),
  };
}
