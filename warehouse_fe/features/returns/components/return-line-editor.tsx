import Link from 'next/link';
import { useReturnLineEditor } from '../hooks/use-return-line-editor';
import { RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/button';
import { RETURN_EVENT } from '@/constants';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import type { ReturnLineDraft } from '../types/return.types';
import { RETURN_DISPOSITION_DESCRIPTIONS } from '../return.constants';
export function ReturnLineEditor({
  label,
  max,
  value,
  onChange,
  locations,
  warehouseId,
  locationsLoading = false,
  locationsError,
  onReloadLocations,
  locationsHref,
  qc = false,
  destruction = false,
}: {
  label: string;
  max: string;
  value: ReturnLineDraft;
  onChange: (value: ReturnLineDraft) => void;
  locations: WarehouseLocation[];
  warehouseId: number;
  locationsLoading?: boolean;
  locationsError?: string;
  onReloadLocations?: () => void;
  locationsHref?: string;
  qc?: boolean;
  destruction?: boolean;
}) {
  const f = useReturnLineEditor({
    value,
    max,
    onChange,
    locations,
    warehouseId,
    locationsLoading,
    locationsError,
    qc,
    destruction,
  });
  const { descriptionId, destinationId, destinations, destinationLabel } = f;
  return (
    <Card disabled={f.disabled} as="fieldset" className="min-w-0 p-3">
      <legend className="max-w-full px-1 text-sm font-semibold [overflow-wrap:anywhere]">
        {label}
      </legend>
      <p className="mb-2 text-xs text-[#647068]">
        Còn được {destruction ? 'hủy' : qc ? RETURN_EVENT.QC : 'trả'}: {max} · Đơn vị cơ sở
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Số lượng">
          <Input
            className="mt-1"
            type="number"
            min="0.0001"
            step="0.0001"
            max={max}
            value={value.quantity}
            onChange={(e) => f.changeQuantity(e.target.value)}
          />
        </FormField>
        {!destruction && (
          <>
            <FormField label="Phân loại">
              <Select
                className="mt-1"
                value={value.disposition}
                aria-describedby={descriptionId}
                onChange={(e) => f.changeDisposition(e.target.value)}
              >
                {f.classifications.map(([key, text]) => (
                  <option key={key} value={key}>
                    {text}
                  </option>
                ))}
              </Select>
              <span id={descriptionId} className="mt-2 block text-xs font-normal text-[#647068]">
                {RETURN_DISPOSITION_DESCRIPTIONS[value.disposition]}
              </span>
            </FormField>
            <FormField label="Ô kệ đích" required={f.required}>
              <Select
                className="mt-1"
                value={value.locationId}
                disabled={f.unavailable}
                required={f.required}
                aria-invalid={Boolean(f.error)}
                aria-describedby={destinationId}
                onChange={(e) => f.changeLocation(e.target.value)}
              >
                <option value="">{f.placeholder}</option>
                {destinations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullPath || l.code}
                  </option>
                ))}
              </Select>
              <span id={destinationId} className="mt-2 block text-xs font-normal text-[#647068]">
                Chỉ hiển thị ô BIN đang hoạt động, mục đích {destinationLabel}, thuộc kho của đơn.
              </span>
            </FormField>
          </>
        )}
      </div>
      {f.error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {label}: {f.error}
        </p>
      )}
      {f.empty && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
        >
          <p className="flex-1">
            Kho chưa có ô {destinationLabel.toLowerCase()} phù hợp. Nhờ người có quyền quản lý vị
            trí vào Danh mục → Vị trí kho để tạo hoặc kích hoạt ô BIN có mục đích {destinationLabel}
            , sau đó tải lại danh sách.
          </p>
          {locationsHref && (
            <Link
              href={locationsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline"
            >
              Mở vị trí kho
            </Link>
          )}
          {onReloadLocations && (
            <IconButton
              type="button"
              aria-label="Tải lại danh sách ô kệ"
              title="Tải lại danh sách ô kệ"
              onClick={onReloadLocations}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
            </IconButton>
          )}
        </div>
      )}
    </Card>
  );
}
