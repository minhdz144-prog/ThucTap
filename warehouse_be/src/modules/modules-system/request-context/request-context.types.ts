import { WAREHOUSE_SCOPE_MODE } from '../../../common/constant';

export type WarehouseScope =
  | { kind: typeof WAREHOUSE_SCOPE_MODE.PUBLIC }
  | {
      kind: typeof WAREHOUSE_SCOPE_MODE.GLOBAL;
      warehouseIds: readonly bigint[];
    }
  | { kind: typeof WAREHOUSE_SCOPE_MODE.SELECTED; warehouseId: bigint }
  | {
      kind: typeof WAREHOUSE_SCOPE_MODE.MULTIPLE;
      warehouseIds: readonly bigint[];
    };

export interface RequestContext {
  actorId?: bigint;
  warehouseScope: WarehouseScope;
}
