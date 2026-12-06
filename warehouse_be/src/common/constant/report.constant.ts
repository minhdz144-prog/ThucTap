export enum ExpiryRiskFilter {
  ALL = 'ALL',
  EXPIRING_3_DAYS = 'EXPIRING_3_DAYS',
  EXPIRING_7_DAYS = 'EXPIRING_7_DAYS',
  EXPIRED = 'EXPIRED',
  SAFE = 'SAFE',
}

export const EXPIRY_WARNING_DAYS = { URGENT: 3, SOON: 7 } as const;
