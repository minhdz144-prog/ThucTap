'use client';
import { useOutboundDispatchHistory } from '../hooks/use-outbound-dispatch-history';
import { Button } from '@/components/ui/button';
import type { OutboundOrder } from '../types/outbound.types';

export function OutboundDispatchHistory({ order }: { order: OutboundOrder }) {
  const { page, setPage, history } = useOutboundDispatchHistory({ order });

  return (
    <section className="space-y-2 border-t pt-3" aria-label="Lịch sử bàn giao">
      <h4 className="font-medium">Lịch sử bàn giao theo đợt</h4>
      {history.loading && (
        <p role="status" className="text-sm">
          Đang tải lịch sử…
        </p>
      )}
      {history.error && (
        <div role="alert">
          <p>{history.error}</p>
          <Button variant="outline" onClick={() => void history.reload()}>
            Thử lại
          </Button>
        </div>
      )}
      {history.data?.items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Chưa có đợt xuất được ghi nhận qua chức năng xuất theo kiện.
        </p>
      )}
      {history.data?.items.map((dispatch) => (
        <div key={dispatch.id} className="rounded border p-3 text-sm">
          <p>
            {new Date(dispatch.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}{' '}
            · {dispatch.carrierName} · Vận đơn {dispatch.trackingNumber || '—'}
          </p>
          <p>Kiện: {dispatch.packages.map((pack) => pack.packageNo).join(', ')}</p>
          {dispatch.packages.map((pack) => (
            <p key={pack.packageId}>
              {pack.packageNo}
              {pack.weight ? ` · ${pack.weight} kg` : ''} ·{' '}
              {pack.contents
                .map((item) => `SKU ${item.skuId}, lô ${item.lotId ?? '—'}: ${item.quantity}`)
                .join('; ')}
            </p>
          ))}
        </div>
      ))}
      {history.data && history.data.pagination.totalPages > 1 && (
        <div className="flex items-center gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Trước
          </Button>
          <span>
            {page} / {history.data.pagination.totalPages}
          </span>
          <Button
            variant="outline"
            disabled={page >= history.data.pagination.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Sau
          </Button>
        </div>
      )}
    </section>
  );
}
