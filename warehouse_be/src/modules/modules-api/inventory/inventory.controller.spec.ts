import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { PERMISSION } from '../../../common/constant/permission.constant';
import { PERMISSION_KEY } from '../../../common/decorators/permission.decorator';
import { QueryInventoryDto } from './dto/query-inventory.dto';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

describe('InventoryController', () => {
  let controller: InventoryController;
  let service: jest.Mocked<InventoryService>;
  let reflector: Reflector;

  beforeEach(async () => {
    const mockService = {
      findAll: jest.fn(),
      findOne: jest.fn(),
      createReservation: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [InventoryController],
      providers: [
        {
          provide: InventoryService,
          useValue: mockService,
        },
        Reflector,
      ],
    }).compile();

    controller = module.get<InventoryController>(InventoryController);
    service = module.get(InventoryService);
    reflector = module.get<Reflector>(Reflector);
  });

  describe('Permissions and metadata', () => {
    it('requires INVENTORY.READ permission on findAll', () => {
      const permission = reflector.get(PERMISSION_KEY, controller.findAll);
      expect(permission).toBe(PERMISSION.INVENTORY.READ);
    });

    it('requires INVENTORY.READ permission on findOne', () => {
      const permission = reflector.get(PERMISSION_KEY, controller.findOne);
      expect(permission).toBe(PERMISSION.INVENTORY.READ);
    });

    it('requires INVENTORY.RESERVE permission on createReservation', () => {
      const permission = reflector.get(
        PERMISSION_KEY,
        controller.createReservation,
      );
      expect(permission).toBe(PERMISSION.INVENTORY.RESERVE);
    });
  });

  describe('findAll', () => {
    it('handles Swagger query params (?warehouseId=1&locationId=1024&skuId=2001&page=1&pageSize=10) successfully', async () => {
      const query: QueryInventoryDto = {
        warehouseId: 1,
        locationId: 1024,
        skuId: 2001,
        page: 1,
        pageSize: 10,
      };

      const mockResult = {
        items: [],
        pagination: {
          page: 1,
          pageSize: 10,
          total: 0,
          totalPages: 0,
        },
      };

      service.findAll.mockResolvedValue(mockResult as any);

      const response = await controller.findAll(query);

      expect(service.findAll).toHaveBeenCalledWith(query, undefined);
      expect(response).toEqual({
        data: mockResult,
        message: 'Get inventory list successfully',
        status: 'success',
        statusCode: 200,
      });
    });
  });

  describe('findOne', () => {
    it('returns detail successfully', async () => {
      const mockItem = { id: 1n, warehouse_id: 1n };
      service.findOne.mockResolvedValue(mockItem as any);

      const response = await controller.findOne({ id: 1 });

      expect(service.findOne).toHaveBeenCalledWith(1, undefined);
      expect(response).toEqual({
        data: { id: '1', warehouse_id: '1' },
        message: 'Get inventory detail successfully',
        status: 'success',
        statusCode: 200,
      });
    });
  });

  describe('createReservation', () => {
    it('creates reservation successfully', async () => {
      const dto = {
        inventoryId: 1,
        quantity: 5,
        referenceTypeId: 10,
        referenceId: 'SO-100',
      };
      const mockReservation = { id: 100n, quantity: 5 };
      service.createReservation.mockResolvedValue(mockReservation as any);

      const response = await controller.createReservation(dto);

      expect(service.createReservation).toHaveBeenCalledWith(dto);
      expect(response).toEqual({
        data: { id: '100', quantity: 5 },
        message: 'Stock reservation created successfully',
        status: 'success',
        statusCode: 200,
      });
    });
  });
});
