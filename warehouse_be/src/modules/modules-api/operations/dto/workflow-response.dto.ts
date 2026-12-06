import {
  ALLOCATION_STRATEGY,
  HttpStatus,
  WORKFLOW_ERROR_DESCRIPTIONS,
  MOVEMENT_KIND,
  RESPONSE_STATUS,
  STATUS,
  ShortageAction,
} from '../../../../common/constant';

import { applyDecorators, Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';

const id = {
  oneOf: [{ type: 'integer' }, { type: 'string' }],
  description: 'ID lớn hơn giới hạn số nguyên JavaScript được trả dạng chuỗi',
};
const quantity = {
  type: String,
  example: '10',
  description:
    'Decimal lưu trong database được trả dạng chuỗi; các tổng tiến độ được trả dạng number',
};

export class WorkflowPaginationDto {
  @ApiProperty() page: number;
  @ApiProperty() pageSize: number;
  @ApiProperty() total: number;
  @ApiProperty() totalPages: number;
}
export class WorkflowProgressDto {
  @ApiProperty() requiredQuantity: number;
  @ApiProperty() pickedQuantity: number;
  @ApiProperty() packedQuantity: number;
  @ApiProperty() shippedQuantity: number;
  @ApiProperty() pickingPercent: number;
}
export class WorkflowStockDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty(id) warehouseId: number | string;
  @ApiProperty(id) skuId: number | string;
  @ApiProperty(id) locationId: number | string;
  @ApiProperty({ ...id, nullable: true }) lotId: number | string | null;
  @ApiProperty(quantity) qtyOnHand: string;
  @ApiProperty(quantity) qtyReserved: string;
  @ApiProperty(quantity) qtyAvailable: string;
  @ApiPropertyOptional({ type: Object }) location?: object;
  @ApiPropertyOptional({ type: Object, nullable: true }) lot?: object | null;
  @ApiPropertyOptional({ type: Object }) sku?: object;
}
export class WorkflowReservationDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty(id) inventoryId: number | string;
  @ApiProperty() referenceId: string;
  @ApiProperty(quantity) quantity: string;
  @ApiProperty({ enum: [STATUS.ACTIVE, STATUS.RELEASED, STATUS.COMPLETED] })
  status: string;
}
export class WorkflowAllocationDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty(id) lineId: number | string;
  @ApiProperty(id) inventoryId: number | string;
  @ApiProperty({ ...id, nullable: true }) reservationId: number | string | null;
  @ApiProperty({ ...id, nullable: true }) stagingInventoryId:
    | number
    | string
    | null;
  @ApiProperty({ ...id, nullable: true }) stagingReservationId:
    | number
    | string
    | null;
  @ApiProperty(quantity) quantity: string;
  @ApiProperty(quantity) pickedQuantity: string;
  @ApiProperty(quantity) packedQuantity: string;
  @ApiProperty(quantity) shippedQuantity: string;
  @ApiProperty({
    enum: [
      STATUS.PLANNED,
      STATUS.RESERVED,
      STATUS.PICKED,
      STATUS.PACKED,
      STATUS.SHIPPED,
      STATUS.RELEASED,
    ],
  })
  status: string;
  @ApiProperty({ type: WorkflowStockDto }) inventory: WorkflowStockDto;
  @ApiProperty({ type: WorkflowReservationDto, nullable: true })
  reservation: WorkflowReservationDto | null;
  @ApiProperty({ type: WorkflowReservationDto, nullable: true })
  stagingReservation: WorkflowReservationDto | null;
}
export class WorkflowOrderLineDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty(id) lineId: number | string;
  @ApiProperty(id) skuId: number | string;
  @ApiProperty({ ...id, nullable: true }) uomId: number | string | null;
  @ApiProperty(quantity) requestedQuantity: string;
  @ApiProperty(quantity) baseQuantity: string;
  @ApiProperty(quantity) targetQuantity: string;
  @ApiProperty(quantity) cancelledQuantity: string;
  @ApiProperty(quantity) unitPrice: string;
  @ApiProperty() allocatedQuantity: number;
  @ApiProperty() reservedQuantity: number;
  @ApiProperty() pickedQuantity: number;
  @ApiProperty() packedQuantity: number;
  @ApiProperty() shippedQuantity: number;
  @ApiProperty() shortageQuantity: number;
  @ApiProperty({ type: [WorkflowAllocationDto] })
  allocations: WorkflowAllocationDto[];
  @ApiProperty({ type: [Object] }) shortageActions: object[];
  @ApiProperty({ type: [Object] }) weights: object[];
}
export class WorkflowPackageDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty() packageNo: string;
  @ApiProperty(id) orderId: number | string;
  @ApiProperty({
    enum: [STATUS.DRAFT, STATUS.PACKED, STATUS.SHIPPED, STATUS.CANCELLED],
  })
  status: string;
  @ApiProperty({ ...quantity, nullable: true }) weight: string | null;
  @ApiProperty({ nullable: true }) label: string | null;
  @ApiProperty({
    type: [Object],
    description:
      'Mỗi dòng gồm id, packageId, allocationId và quantity (Decimal string)',
  })
  items: object[];
}
export class WorkflowOrderDto {
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deliveryDate: string | null;
  @ApiProperty({
    type: Object,
    description:
      'minimumShelfLifeDays, minimumExpiryDate (DATE), deliveryDateRequired',
  })
  shelfLifePolicy: object;
  @ApiProperty(id) id: number | string;
  @ApiProperty(id) orderId: number | string;
  @ApiProperty() orderNo: string;
  @ApiProperty(id) warehouseId: number | string;
  @ApiPropertyOptional({
    type: Object,
    description: 'Warehouse id and name on list responses',
  })
  warehouse?: { id: number | string; name: string };
  @ApiProperty({ ...id, nullable: true }) parentOrderId: number | string | null;
  @ApiProperty({
    enum: [
      STATUS.DRAFT,
      STATUS.ALLOCATED,
      STATUS.SHORTAGE,
      STATUS.RESERVED,
      STATUS.PICKING,
      STATUS.STAGED,
      STATUS.PACKING,
      STATUS.PACKED,
      STATUS.SHIPPED,
      STATUS.CANCELLED,
    ],
  })
  status: string;
  @ApiProperty() customerName: string;
  @ApiProperty() shippingAddress: string;
  @ApiProperty({ nullable: true }) carrierName: string | null;
  @ApiProperty({ nullable: true }) trackingNumber: string | null;
  @ApiProperty({ type: [WorkflowOrderLineDto] }) items: WorkflowOrderLineDto[];
  @ApiProperty({ type: WorkflowProgressDto }) progress: WorkflowProgressDto;
  @ApiProperty({ type: [WorkflowPackageDto] }) packages: WorkflowPackageDto[];
  @ApiProperty({ type: Object, nullable: true }) pickTask: object | null;
  @ApiProperty({ type: [Object] }) backorders: object[];
  @ApiPropertyOptional() replayed?: boolean;
}
export class WorkflowMovementLineDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty(id) skuId: number | string;
  @ApiProperty({ ...id, nullable: true }) lotId: number | string | null;
  @ApiProperty(id) fromLocationId: number | string;
  @ApiProperty(id) toLocationId: number | string;
  @ApiProperty(quantity) requestedQuantity: string;
  @ApiProperty(quantity) quantity: string;
  @ApiProperty({ type: Object }) fromLocation: object;
  @ApiProperty({ type: Object }) toLocation: object;
  @ApiProperty({ type: Object }) sku: object;
}
export class WorkflowMovementDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty() taskNo: string;
  @ApiProperty(id) warehouseId: number | string;
  @ApiProperty({ ...id, nullable: true }) receiptId: number | string | null;
  @ApiProperty({ enum: [MOVEMENT_KIND.PUTAWAY, MOVEMENT_KIND.TRANSFER] })
  kind: string;
  @ApiProperty({
    enum: [
      STATUS.REQUESTED,
      STATUS.IN_PROGRESS,
      STATUS.CONFIRMED,
      STATUS.CANCELLED,
    ],
  })
  status: string;
  @ApiProperty({ type: [WorkflowMovementLineDto] })
  items: WorkflowMovementLineDto[];
  @ApiPropertyOptional() replayed?: boolean;
}
export class WorkflowPlanAllocationDto {
  @ApiProperty() inventoryId: number;
  @ApiPropertyOptional() allocationId?: number;
  @ApiProperty() locationId: number;
  @ApiProperty() locationCode: string;
  @ApiProperty({ nullable: true }) lotId: number | null;
  @ApiProperty({ nullable: true }) lotNo: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiryDate: string | null;
  @ApiProperty() allocatedQuantity: number;
  @ApiProperty() availableBefore: number;
}
export class WorkflowPlanLineDto {
  @ApiProperty({ nullable: true }) lineId: number | null;
  @ApiProperty() skuId: number;
  @ApiProperty() requiredBaseQty: number;
  @ApiProperty() allocatedTotal: number;
  @ApiProperty() shortageQty: number;
  @ApiProperty({
    nullable: true,
    enum: ['INSUFFICIENT_SHELF_LIFE', 'INSUFFICIENT_STOCK'],
  })
  shortageReason: string | null;
  @ApiProperty({ type: [WorkflowPlanAllocationDto] })
  allocations: WorkflowPlanAllocationDto[];
}
export class WorkflowPlanDto {
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deliveryDate: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  minimumExpiryDate: string | null;
  @ApiProperty({ minimum: 0, maximum: 365, default: 2 })
  minimumShelfLifeDays: number;
  @ApiPropertyOptional() orderId?: number;
  @ApiPropertyOptional() orderNo?: string;
  @ApiProperty() warehouseId: number;
  @ApiProperty({ enum: [ALLOCATION_STRATEGY.FEFO] }) allocationStrategy: string;
  @ApiProperty() hasShortage: boolean;
  @ApiProperty({ type: [WorkflowPlanLineDto] }) items: WorkflowPlanLineDto[];
}
export class WorkflowShortageDto {
  @ApiProperty() orderNo: string;
  @ApiProperty() lineId: number;
  @ApiProperty({
    enum: [
      ShortageAction.SHORT_SHIP,
      ShortageAction.SUBSTITUTION,
      ShortageAction.BACKORDER,
    ],
  })
  action: string;
  @ApiProperty() fulfilledQuantity: number;
  @ApiProperty() shortageQuantity: number;
  @ApiPropertyOptional() substituteLineId?: number;
  @ApiPropertyOptional() backorderNo?: string;
  @ApiProperty({ type: WorkflowOrderDto }) order: WorkflowOrderDto;
}
export class WorkflowShortageLineDto {
  @ApiProperty(id) lineId: number | string;
  @ApiProperty(id) skuId: number | string;
  @ApiProperty() shortageQuantity: number;
  @ApiProperty({ type: [Object] }) actions: object[];
}
export class WorkflowHoldDto {
  @ApiProperty(id) allocationId: number | string;
  @ApiProperty({ type: WorkflowReservationDto })
  sourceReservation: WorkflowReservationDto;
  @ApiProperty({ ...id, nullable: true }) stagingReservationId:
    | number
    | string
    | null;
  @ApiProperty({ type: WorkflowReservationDto, nullable: true })
  stagingReservation: WorkflowReservationDto | null;
}
export class WorkflowPickTaskDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty() taskNo: string;
  @ApiProperty(id) orderId: number | string;
  @ApiProperty({
    enum: [
      STATUS.REQUESTED,
      STATUS.IN_PROGRESS,
      STATUS.COMPLETED,
      STATUS.CANCELLED,
    ],
  })
  status: string;
  @ApiProperty({ ...id, nullable: true }) assignedTo: number | string | null;
  @ApiPropertyOptional({ type: [Object] }) items?: object[];
  @ApiPropertyOptional({ type: [Object] }) route?: object[];
  @ApiPropertyOptional({ type: WorkflowOrderDto }) order?: WorkflowOrderDto;
  @ApiPropertyOptional({ type: WorkflowProgressDto })
  progress?: WorkflowProgressDto;
  @ApiPropertyOptional() replayed?: boolean;
}
export class WorkflowWeightDto {
  @ApiProperty(id) id: number | string;
  @ApiProperty(id) lineId: number | string;
  @ApiProperty(id) uomId: number | string;
  @ApiProperty(quantity) theoreticalQuantity: string;
  @ApiProperty(quantity) actualWeight: string;
  @ApiProperty() weightVariance: number;
  @ApiProperty() variancePercentage: number;
}
export class WorkflowSuggestionDto {
  @ApiProperty() warehouseId: number;
  @ApiProperty() skuId: number;
  @ApiProperty() skuCode: string;
  @ApiProperty() skuName: string;
  @ApiProperty() quantityToPutaway: number;
  @ApiProperty({
    type: [Object],
    description:
      'locationId, code, fullPath, currentLoad, maxWeight, availableCapacity (đơn vị chuẩn), isRecommended. Giới hạn null nghĩa là không giới hạn.',
  })
  recommendedLocations: object[];
}

export function ApiWorkflowResponse(
  model: Type<unknown>,
  status = HttpStatus.OK,
  shape: 'detail' | 'array' | 'list' = 'detail',
) {
  const item = { $ref: getSchemaPath(model) };
  const data =
    shape === 'array'
      ? { type: 'array', items: item }
      : shape === 'list'
        ? {
            type: 'object',
            required: ['items', 'pagination', 'stats'],
            properties: {
              items: { type: 'array', items: item },
              pagination: { $ref: getSchemaPath(WorkflowPaginationDto) },
              stats: {
                type: 'object',
                additionalProperties: { type: 'integer' },
              },
            },
          }
        : item;
  return applyDecorators(
    ApiExtraModels(model, WorkflowPaginationDto),
    ApiResponse({
      status,
      schema: {
        type: 'object',
        required: ['status', 'statusCode', 'message', 'data'],
        properties: {
          status: { type: 'string', enum: [RESPONSE_STATUS.SUCCESS] },
          statusCode: { type: 'integer', example: status },
          message: { type: 'string' },
          data,
        },
      },
    }),
  );
}
export function ApiWorkflowErrors() {
  return applyDecorators(
    ...Object.entries(WORKFLOW_ERROR_DESCRIPTIONS).map(([code, description]) =>
      ApiResponse({
        status: Number(code),
        description,
        schema: {
          type: 'object',
          properties: {
            statusCode: { type: 'integer', example: Number(code) },
            message: {
              oneOf: [
                { type: 'string' },
                { type: 'array', items: { type: 'string' } },
              ],
            },
            error: { type: 'string' },
          },
        },
      }),
    ),
  );
}
