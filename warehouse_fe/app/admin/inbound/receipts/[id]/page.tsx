import { ReceiptDetailPage } from '@/features/inbound/components/receipt-detail-page';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ warehouseId?: string }>;
}) {
  const [{ id }, { warehouseId }] = await Promise.all([params, searchParams]);
  return <ReceiptDetailPage receiptId={Number(id)} initialWarehouseId={Number(warehouseId)} />;
}
