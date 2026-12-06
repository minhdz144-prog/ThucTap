import { TransferService } from './transfer.service';
import { MovementTasksService } from '../operations/movement-tasks.service';

describe('TransferService document contract', () => {
  const movement = { legacy: jest.fn() };
  const service = new TransferService(
    movement as unknown as MovementTasksService,
  );
  beforeEach(() => jest.clearAllMocks());
  it('creates a persisted TRANSFER document without executing stock movement', async () => {
    const dto = {
      warehouseId: 1,
      skuId: 1,
      fromLocationId: 2,
      toLocationId: 3,
      quantity: 5,
    };
    movement.legacy.mockResolvedValue({ id: 7n, status: 'REQUESTED' });
    expect(await service.createTransferRequest(dto)).toEqual({
      id: 7n,
      status: 'REQUESTED',
    });
    expect(movement.legacy).toHaveBeenCalledWith('TRANSFER', dto, false);
  });
  it('confirms the saved document through the shared atomic movement service', async () => {
    const dto = {
      warehouseId: 1,
      transferNo: 'TR-1',
      skuId: 1,
      fromLocationId: 2,
      toLocationId: 3,
      quantity: 5,
    };
    movement.legacy.mockResolvedValue({ id: 7n, status: 'CONFIRMED' });
    expect((await service.confirmTransfer(dto)).status).toBe('CONFIRMED');
    expect(movement.legacy).toHaveBeenCalledWith('TRANSFER', dto, true);
  });
});
