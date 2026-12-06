import { LedgerPage } from '@/features/ledger/components/ledger-page';
import { parseLedgerFilter } from '@/features/reports/utils/report.utils';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LedgerPage initial={parseLedgerFilter(await searchParams)} />;
}
