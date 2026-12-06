import { StatusBadge } from '@/components/common/status-badge';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { DATE_CONSTANTS, LOCALE } from '@/constants';
import type { Receipt, ReceiptLine } from '@/features/inbound/types/inbound.types';
import { receiptStatusLabel } from '@/features/inbound/utils/receipt-actions';

const quantityFormatter = new Intl.NumberFormat(LOCALE.VI, { maximumFractionDigits: 4 });

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString(LOCALE.VI);
}

function formatDateOnly(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(LOCALE.VI, { timeZone: DATE_CONSTANTS.UTC });
}

function Quantity({ value, unit }: { value: number | null; unit: string }) {
  return value === null ? (
    <span className="text-[#77827B]">Chưa nhận</span>
  ) : (
    <span>
      {quantityFormatter.format(value)} {unit}
    </span>
  );
}

function MobileReceiptLine({ item }: { item: ReceiptLine }) {
  return (
    <article className="space-y-2 p-4">
      <div className="min-w-0">
        <p className="font-semibold text-[#26332B]">{item.skuName}</p>
        <p className="mt-0.5 font-mono text-xs text-[#77827B]">{item.skuCode}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-[#77827B]">Dự kiến</dt>
          <dd className="font-semibold">
            <Quantity value={item.expectedQuantity} unit={item.uomCode} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#77827B]">Đã nhận</dt>
          <dd className="font-semibold">
            <Quantity value={item.receivedQuantity} unit={item.uomCode} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#77827B]">Mã lô</dt>
          <dd className="break-words">{item.lotNo || '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#77827B]">Ngày sản xuất</dt>
          <dd>{formatDateOnly(item.manufacturedAt)}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#77827B]">Hạn sử dụng</dt>
          <dd>{formatDateOnly(item.expiryDate)}</dd>
        </div>
      </dl>
      {item.note && (
        <p className="border-t border-[#E1E6E3] pt-2 text-sm text-[#647068]">
          Ghi chú: {item.note}
        </p>
      )}
    </article>
  );
}

export function ReceiptDetailContent({ receipt }: { receipt: Receipt }) {
  return (
    <div className="space-y-3">
      <Card as="section" aria-label="Thông tin phiếu" shadow="default" className="p-4 sm:p-3">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E1E6E3] pb-4">
          <div>
            <p className="font-mono text-base font-semibold text-[#21744F]">{receipt.receiptNo}</p>
            <p className="mt-1 text-sm text-[#77827B]">
              Phiếu tiếp nhận hàng · {receipt.items.length} dòng
            </p>
          </div>
          <StatusBadge status={receiptStatusLabel(receipt.status)} />
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[#77827B]">Nhà cung cấp</dt>
            <dd className="mt-1 font-semibold text-[#26332B]">{receipt.supplier.name}</dd>
            <dd className="font-mono text-xs text-[#77827B]">{receipt.supplier.code}</dd>
          </div>
          <div>
            <dt className="text-[#77827B]">Kho tiếp nhận</dt>
            <dd className="mt-1 font-semibold text-[#26332B]">{receipt.warehouse.name}</dd>
            <dd className="font-mono text-xs text-[#77827B]">{receipt.warehouse.code}</dd>
          </div>
          <div>
            <dt className="text-[#77827B]">Tạo lúc</dt>
            <dd className="mt-1 font-semibold text-[#26332B]">
              {formatDateTime(receipt.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[#77827B]">Xác nhận lúc</dt>
            <dd className="mt-1 font-semibold text-[#26332B]">
              {receipt.confirmedAt ? formatDateTime(receipt.confirmedAt) : 'Chưa xác nhận'}
            </dd>
          </div>
        </dl>
        {receipt.note && (
          <p className="mt-4 rounded-lg bg-[#F7F9F8] p-3 text-sm text-[#425047]">
            Ghi chú phiếu: {receipt.note}
          </p>
        )}
      </Card>

      <Card
        as="section"
        aria-label="Dòng hàng tiếp nhận"
        shadow="default"
        className="overflow-hidden"
      >
        <div className="border-b border-[#E1E6E3] px-4 py-4 sm:px-5">
          <h2 className="font-semibold text-[#26332B]">
            Dòng hàng tiếp nhận ({receipt.items.length})
          </h2>
        </div>
        <DataTable
          items={receipt.items}
          getKey={(item) => item.id}
          emptyText="Phiếu chưa có dòng hàng."
          columns={[
            {
              id: 'sku',
              header: 'Mã / Tên hàng',
              render: (item) => (
                <>
                  <strong>{item.skuName}</strong>
                  <p className="font-mono text-xs text-[#77827B]">{item.skuCode}</p>
                </>
              ),
            },
            {
              id: 'expected',
              header: 'Dự kiến',
              render: (item) => <Quantity value={item.expectedQuantity} unit={item.uomCode} />,
            },
            {
              id: 'received',
              header: 'Đã nhận',
              render: (item) => <Quantity value={item.receivedQuantity} unit={item.uomCode} />,
            },
            { id: 'lot', header: 'Mã lô', render: (item) => item.lotNo || '—' },
            {
              id: 'manufacture',
              detailOnly: true,
              header: 'Ngày sản xuất',
              render: (item) => formatDateOnly(item.manufacturedAt),
            },
            {
              id: 'expiry',
              priority: 1,
              header: 'Hạn sử dụng',
              render: (item) => formatDateOnly(item.expiryDate),
            },
            { id: 'note', detailOnly: true, header: 'Ghi chú', render: (item) => item.note || '—' },
          ]}
          renderMobile={(item) => <MobileReceiptLine item={item} />}
        />
      </Card>
    </div>
  );
}
