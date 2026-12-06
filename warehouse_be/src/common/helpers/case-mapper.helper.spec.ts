import { mapKeysToCamelCase, snakeToCamel } from './case-mapper.helper';

describe('case mapper', () => {
  it('converts a snake_case key to camelCase', () => {
    expect(snakeToCamel('reference_type_id')).toBe('referenceTypeId');
  });

  it('recursively converts Prisma-like plain objects without mutating them', () => {
    const createdAt = new Date('2026-10-01T00:00:00.000Z');
    const input = {
      warehouse_id: 1,
      created_at: createdAt,
      inventory_rows: [
        { qty_on_hand: 10, lot_detail: { lot_code: 'LOT-001' } },
      ],
    };

    const result = mapKeysToCamelCase(input);

    expect(result).toEqual({
      warehouseId: 1,
      createdAt,
      inventoryRows: [{ qtyOnHand: 10, lotDetail: { lotCode: 'LOT-001' } }],
    });
    expect(input).toHaveProperty('warehouse_id');
    expect(result.createdAt).toBe(createdAt);
  });
});
