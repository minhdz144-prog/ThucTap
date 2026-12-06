export interface AvailabilityQuery {
  warehouseId: string;
  skuId: string;
  deliveryDate?: string;
  minimumShelfLifeDays: number;
}
export interface OutboundAvailability {
  availableBase: string | null;
  baseUom: string | null;
  deliveryDateRequired: boolean;
  minimumShelfLifeDays: number;
  asOf: string;
}
export interface AvailabilityHint {
  text: string;
  warning?: string;
}
