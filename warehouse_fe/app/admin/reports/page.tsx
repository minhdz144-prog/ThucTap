import { InventoryMatrixPage } from '@/features/reports/components/inventory-matrix-page';
import { parseExpiryRisk } from '@/features/reports/utils/expiry.utils';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <InventoryMatrixPage initialRisk={parseExpiryRisk((await searchParams).expiryRisk)} />;
}
