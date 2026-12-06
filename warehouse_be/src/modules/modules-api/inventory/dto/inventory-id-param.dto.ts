import { Identifier } from '../../../../common/validation/numeric-contract';
export class InventoryIdParamDto {
  @Identifier() id: number | string;
}
