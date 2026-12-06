export interface LocationStockSummary {
  locationId: string;
  balances: number;
  availableBalances: number;
  blockedBalances: number;
  frozen?: boolean;
}
